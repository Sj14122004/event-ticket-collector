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
import { CaptchaRequiredError, InvalidCredentialsError } from '../../shared/errors'

/** Failed logins (per email, recent) after which a human check is required. */
export const CAPTCHA_AFTER_FAILED_LOGINS = 3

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

export interface LoginInput {
  email: string
  password: string
  rememberMe?: boolean
  /** Token from the human check; required once an email has 3 recent failed logins. */
  captchaToken?: string
}

/** Emails are compared and stored trimmed and lower-case. */
export const normaliseEmail = (email: string) => email.trim().toLowerCase()

const toPublicUser = ({ id, name, email, role }: User): PublicUser => ({ id, name, email, role })

/** Business rules for accounts: sign up, log in, magic links and password resets. */
export class AuthService {
  private readonly deps: AuthServiceDependencies
  /** A real hash to check against when the email is unknown, so both cases take the same time. */
  private readonly decoyHash: Promise<string>

  constructor(deps: AuthServiceDependencies) {
    this.deps = deps
    this.decoyHash = deps.hasher.hash('decoy-password-for-timing')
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

  async login({ email, password, rememberMe = false, captchaToken }: LoginInput): Promise<AuthResult> {
    const { users, loginFailures, hasher, captcha } = this.deps
    const normalised = normaliseEmail(email)

    if ((await loginFailures.countRecent(normalised)) >= CAPTCHA_AFTER_FAILED_LOGINS) {
      const passedCheck = captchaToken ? await captcha.verify(captchaToken) : false
      if (!passedCheck) throw new CaptchaRequiredError()
    }

    const user = await users.findByEmail(normalised)
    const passwordMatches = await hasher.verify(password, user?.passwordHash ?? (await this.decoyHash))
    if (!user || !passwordMatches) {
      const failures = await loginFailures.recordFailure(normalised)
      throw new InvalidCredentialsError(failures >= CAPTCHA_AFTER_FAILED_LOGINS)
    }

    await loginFailures.clear(normalised)
    return this.signIn(user, rememberMe)
  }

  private signIn(user: User, rememberMe: boolean): AuthResult {
    return { token: this.deps.tokens.issue(user, { rememberMe }), user: toPublicUser(user) }
  }
}
