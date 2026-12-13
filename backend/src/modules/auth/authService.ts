import type { CaptchaVerifier } from './captchaVerifier'
import type { EmailSender } from './emailSender'
import type { PasswordHasher } from './passwordHasher'
import type {
  LoginFailureRepository,
  OneTimeTokenRepository,
  PublicUser,
  User,
  UserRepository,
} from './repositories'
import type { TokenService } from './tokenService'

export interface AuthServiceDependencies {
  users: UserRepository
  loginFailures: LoginFailureRepository
  oneTimeTokens: OneTimeTokenRepository
  hasher: PasswordHasher
  tokens: TokenService
  captcha: CaptchaVerifier
  emails: EmailSender
  /** Public URL of the frontend, used to build links in emails. */
  appUrl: string
  now?: () => Date
}

export interface AuthResult {
  token: string
  user: PublicUser
}

export interface RegisterInput {
  name: string
  email: string
  password: string
}

/** Emails are compared and stored trimmed and lower-case. */
export const normaliseEmail = (email: string) => email.trim().toLowerCase()

const toPublicUser = ({ id, name, email, role }: User): PublicUser => ({ id, name, email, role })

/** Business rules for accounts: sign up, log in, magic links and password resets. */
export class AuthService {
  private readonly deps: AuthServiceDependencies

  constructor(deps: AuthServiceDependencies) {
    this.deps = deps
  }

  async checkEmail(email: string): Promise<boolean> {
    return (await this.deps.users.findByEmail(normaliseEmail(email))) !== null
  }

  async register({ name, email, password }: RegisterInput): Promise<AuthResult> {
    const user = await this.deps.users.create({
      name: name.trim(),
      email: normaliseEmail(email),
      passwordHash: await this.deps.hasher.hash(password),
    })
    return this.signIn(user, false)
  }

  private signIn(user: User, rememberMe: boolean): AuthResult {
    return { token: this.deps.tokens.issue(user, { rememberMe }), user: toPublicUser(user) }
  }
}
