import { createHash, randomBytes } from 'node:crypto'
import type { CaptchaVerifier } from './captchaVerifier'
import type { EmailSender } from './emailSender'
import type { GoogleSignIn } from './googleSignIn'
import type { PasswordHasher } from './passwordHasher'
import type {
  LoginFailureRepository,
  OneTimeTokenPurpose,
  OneTimeTokenRepository,
  PublicUser,
  User,
  UserRepository,
} from './repositories'
import type { SessionLength, TokenService } from './tokenService'
import { withListedAdminRole } from './adminList'
import {
  CaptchaRequiredError,
  EmailTakenError,
  GoogleSignInError,
  InvalidCredentialsError,
  InvalidTokenError,
  UnauthorizedError,
} from '../../shared/errors'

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
  google: GoogleSignIn
  /** Public URL of the frontend, used to build links in emails. */
  appUrl: string
  /** Emails of the accounts that are admins (lower case). */
  adminEmails?: readonly string[]
  now?: () => Date
}

export interface AuthResult {
  token: string
  user: PublicUser
  /** How long the login lasts; the session cookie follows it. */
  sessionLength: SessionLength
}

export interface GoogleAuthResult extends AuthResult {
  /** True when this sign-in created the account. */
  isNewAccount: boolean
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

interface OneTimeLinkEmail {
  purpose: OneTimeTokenPurpose
  lifetimeMinutes: number
  /** Frontend page that handles the link. */
  path: string
  subject: string
  /** Completes "Use this link to …". */
  action: string
  ignoreNote: string
}

/** One-time tokens are stored as SHA-256 hashes: a leaked database row cannot be used as a link. */
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

const firstName = (name: string) => name.split(/\s+/)[0]

export const toPublicUser = ({ id, name, email, role }: User): PublicUser => ({ id, name, email, role })

/** Business rules for accounts: sign up, log in, Google sign-in, magic links and password resets. */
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
    return this.signIn(user, 'week')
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
    return this.signIn(user, rememberMe ? 'month' : 'browser')
  }

  /**
   * Signs in with the one-time code from Google's popup: logs into the account already tied to
   * that Google login, or the account with the same email, or creates a new account.
   */
  async continueWithGoogle(code: string, { rememberMe = false } = {}): Promise<GoogleAuthResult> {
    const profile = await this.deps.google.exchangeCode(code)
    // Only an email Google has verified proves who owns it.
    if (!profile.emailVerified) throw new GoogleSignInError()
    const email = normaliseEmail(profile.email)

    const existing = await this.findAccountForGoogle(profile.googleId, email)
    const length: SessionLength = rememberMe ? 'month' : 'browser'
    if (existing) return { ...(await this.signIn(existing, length)), isNewAccount: false }

    try {
      const created = await this.deps.users.create({ name: profile.name, email, passwordHash: null, googleId: profile.googleId })
      return { ...(await this.signIn(created, length)), isNewAccount: true }
    } catch (error) {
      // Two first sign-ins at the same moment: the other one created the account, so use it.
      const createdMeanwhile = error instanceof EmailTakenError ? await this.findAccountForGoogle(profile.googleId, email) : null
      if (!createdMeanwhile) throw error
      return { ...(await this.signIn(createdMeanwhile, length)), isNewAccount: false }
    }
  }

  /** Emails a one-time sign-in link. Unknown emails get nothing, and the caller cannot tell. */
  async requestMagicLink(email: string): Promise<void> {
    await this.emailOneTimeLink(email, {
      purpose: 'magic_link',
      lifetimeMinutes: MAGIC_LINK_LIFETIME_MINUTES,
      path: '/magic-link',
      subject: 'Your Encore sign-in link',
      action: 'log in to Encore',
      ignoreNote: 'If you did not ask for this, you can ignore this email.',
    })
  }

  async verifyMagicLink(token: string): Promise<AuthResult> {
    const user = await this.userForOneTimeToken(token, 'magic_link')
    return this.signIn(user, 'browser')
  }

  /** Emails a one-time password reset link. Unknown emails get nothing, and the caller cannot tell. */
  async requestPasswordReset(email: string): Promise<void> {
    await this.emailOneTimeLink(email, {
      purpose: 'password_reset',
      lifetimeMinutes: PASSWORD_RESET_LIFETIME_MINUTES,
      path: '/reset-password',
      subject: 'Reset your Encore password',
      action: 'choose a new password',
      ignoreNote: 'If you did not ask for this, your password has not changed and you can ignore this email.',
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

  /** The account for a Google login; the first time, that is the account with the same email, now linked. */
  private async findAccountForGoogle(googleId: string, email: string): Promise<User | null> {
    const { users } = this.deps
    const linked = await users.findByGoogleId(googleId)
    if (linked) return linked

    const sameEmail = await users.findByEmail(email)
    if (!sameEmail) return null
    if (sameEmail.googleId) throw new EmailTakenError() // tied to a different Google account
    // Google has proved this person owns the email. Sign-up never verifies emails, so whoever set
    // the account's password may not be them: linking removes the password (they can set a new
    // one with "Forgot password?"). This stops anyone pre-registering someone else's email.
    return users.linkGoogleAccount(sameEmail.id, googleId)
  }

  /** Creates a single-use token for a registered email and emails it as a link. */
  private async emailOneTimeLink(email: string, link: OneTimeLinkEmail): Promise<void> {
    const user = await this.deps.users.findByEmail(normaliseEmail(email))
    if (!user) return

    const token = randomBytes(32).toString('base64url')
    const expiresAt = new Date(this.now().getTime() + link.lifetimeMinutes * 60_000)
    await this.deps.oneTimeTokens.create({ userId: user.id, purpose: link.purpose, tokenHash: hashToken(token), expiresAt })

    await this.deps.emails.send({
      to: user.email,
      subject: link.subject,
      text: [
        `Hi ${firstName(user.name)},`,
        '',
        `Use this link to ${link.action}. It works once and expires in ${link.lifetimeMinutes} minutes:`,
        `${this.deps.appUrl}${link.path}?token=${token}`,
        '',
        link.ignoreNote,
      ].join('\n'),
    })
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

  private async signIn(account: User, sessionLength: SessionLength): Promise<AuthResult> {
    const user = await withListedAdminRole(account, this.deps.adminEmails ?? [], this.deps.users)
    return { token: this.deps.tokens.issue(user, { length: sessionLength }), user: toPublicUser(user), sessionLength }
  }
}
