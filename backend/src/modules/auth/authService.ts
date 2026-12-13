import { createHash, randomBytes } from 'node:crypto'
import type { CaptchaVerifier } from './captchaVerifier'
import type { EmailSender } from './emailSender'
import type { PasswordHasher } from './passwordHasher'
import type {
  LoginFailureRepository,
  OneTimeTokenPurpose,
  OneTimeTokenRepository,
  PublicUser,
  User,
  UserRepository,
} from './repositories'
import type { TokenService } from './tokenService'
import { CaptchaRequiredError, InvalidCredentialsError, InvalidTokenError, UnauthorizedError } from '../../shared/errors'

/** Failed logins (per email, recent) after which a human check is required. */
export const CAPTCHA_AFTER_FAILED_LOGINS = 3
export const MAGIC_LINK_LIFETIME_MINUTES = 15
export const PASSWORD_RESET_LIFETIME_MINUTES = 30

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

/** One-time tokens are stored as SHA-256 hashes: a leaked database row cannot be used as a link. */
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

const firstName = (name: string) => name.split(/\s+/)[0]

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

  /** Emails a one-time sign-in link. Unknown emails get nothing, and the caller cannot tell. */
  async requestMagicLink(email: string): Promise<void> {
    const user = await this.deps.users.findByEmail(normaliseEmail(email))
    if (!user) return

    const token = await this.createOneTimeToken(user.id, 'magic_link', MAGIC_LINK_LIFETIME_MINUTES)
    await this.deps.emails.send({
      to: user.email,
      subject: 'Your Encore sign-in link',
      text: [
        `Hi ${firstName(user.name)},`,
        '',
        `Use this link to log in to Encore. It works once and expires in ${MAGIC_LINK_LIFETIME_MINUTES} minutes:`,
        `${this.deps.appUrl}/magic-link?token=${token}`,
        '',
        'If you did not ask for this, you can ignore this email.',
      ].join('\n'),
    })
  }

  async verifyMagicLink(token: string): Promise<AuthResult> {
    const user = await this.userForOneTimeToken(token, 'magic_link')
    return this.signIn(user, false)
  }

  /** Emails a one-time password reset link. Unknown emails get nothing, and the caller cannot tell. */
  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.deps.users.findByEmail(normaliseEmail(email))
    if (!user) return

    const token = await this.createOneTimeToken(user.id, 'password_reset', PASSWORD_RESET_LIFETIME_MINUTES)
    await this.deps.emails.send({
      to: user.email,
      subject: 'Reset your Encore password',
      text: [
        `Hi ${firstName(user.name)},`,
        '',
        `Use this link to choose a new password. It works once and expires in ${PASSWORD_RESET_LIFETIME_MINUTES} minutes:`,
        `${this.deps.appUrl}/reset-password?token=${token}`,
        '',
        'If you did not ask for this, your password has not changed and you can ignore this email.',
      ].join('\n'),
    })
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const user = await this.userForOneTimeToken(token, 'password_reset')
    await this.deps.users.updatePassword(user.id, await this.deps.hasher.hash(newPassword))
    await this.deps.loginFailures.clear(user.email)
  }

  async getProfile(userId: string): Promise<PublicUser> {
    const user = await this.deps.users.findById(userId)
    if (!user) throw new UnauthorizedError()
    return toPublicUser(user)
  }

  private async createOneTimeToken(userId: string, purpose: OneTimeTokenPurpose, lifetimeMinutes: number) {
    const token = randomBytes(32).toString('base64url')
    const expiresAt = new Date(this.now().getTime() + lifetimeMinutes * 60_000)
    await this.deps.oneTimeTokens.create({ userId, purpose, tokenHash: hashToken(token), expiresAt })
    return token
  }

  private async userForOneTimeToken(token: string, purpose: OneTimeTokenPurpose): Promise<User> {
    const userId = await this.deps.oneTimeTokens.consume(hashToken(token), purpose)
    const user = userId ? await this.deps.users.findById(userId) : null
    if (!user) throw new InvalidTokenError()
    return user
  }

  private now(): Date {
    return this.deps.now ? this.deps.now() : new Date()
  }

  private signIn(user: User, rememberMe: boolean): AuthResult {
    return { token: this.deps.tokens.issue(user, { rememberMe }), user: toPublicUser(user) }
  }
}
