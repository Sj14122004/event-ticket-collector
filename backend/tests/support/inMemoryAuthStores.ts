/**
 * In-memory stand-ins for the auth repositories, used by fast unit tests.
 * They follow the same contracts as the PostgreSQL repositories (which have their own
 * integration tests against a real database).
 */
import { randomUUID } from 'node:crypto'
import type {
  LoginFailureRepository,
  NewPasskey,
  NewUser,
  OneTimeTokenPurpose,
  OneTimeTokenRepository,
  Passkey,
  PasskeyRepository,
  StoredChallenge,
  User,
  UserRepository,
  WebAuthnCeremony,
  WebAuthnChallengeRepository,
} from '../../src/modules/auth/repositories'
import type { CaptchaVerifier } from '../../src/modules/auth/captchaVerifier'
import type { EmailMessage, EmailSender } from '../../src/modules/auth/emailSender'
import type { GoogleProfile, GoogleSignIn } from '../../src/modules/auth/googleSignIn'
import { EmailTakenError, GoogleSignInError, PasskeyAlreadyRegisteredError } from '../../src/shared/errors'

export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, User>()

  async findByEmail(email: string) {
    return [...this.users.values()].find((user) => user.email === email) ?? null
  }

  async findById(id: string) {
    return this.users.get(id) ?? null
  }

  async findByGoogleId(googleId: string) {
    return [...this.users.values()].find((user) => user.googleId === googleId) ?? null
  }

  async create({ name, email, passwordHash, googleId }: NewUser) {
    if ((await this.findByEmail(email)) || (googleId && (await this.findByGoogleId(googleId)))) throw new EmailTakenError()
    const user: User = { id: randomUUID(), name, email, passwordHash, role: 'user', googleId: googleId ?? null }
    this.users.set(user.id, user)
    return user
  }

  async makeAdmin(userId: string) {
    const user = this.users.get(userId)
    if (user) user.role = 'admin'
  }

  async updatePassword(userId: string, passwordHash: string) {
    const user = this.users.get(userId)
    if (user) user.passwordHash = passwordHash
  }

  async linkGoogleAccount(userId: string, googleId: string) {
    const user = this.users.get(userId)
    if (!user) throw new Error(`No user ${userId}`)
    user.googleId = googleId
    user.passwordHash = null
    return user
  }
}

export class InMemoryLoginFailureRepository implements LoginFailureRepository {
  private readonly failures = new Map<string, number>()

  async countRecent(email: string) {
    return this.failures.get(email) ?? 0
  }

  async recordFailure(email: string) {
    const count = (this.failures.get(email) ?? 0) + 1
    this.failures.set(email, count)
    return count
  }

  async clear(email: string) {
    this.failures.delete(email)
  }
}

interface StoredToken {
  userId: string
  purpose: OneTimeTokenPurpose
  expiresAt: Date
  used: boolean
}

export class InMemoryOneTimeTokenRepository implements OneTimeTokenRepository {
  readonly tokens = new Map<string, StoredToken>()

  constructor(private readonly now: () => Date) {}

  async create({ userId, purpose, tokenHash, expiresAt }: { userId: string; purpose: OneTimeTokenPurpose; tokenHash: string; expiresAt: Date }) {
    this.tokens.set(tokenHash, { userId, purpose, expiresAt, used: false })
  }

  async consume(tokenHash: string, purpose: OneTimeTokenPurpose) {
    const token = this.tokens.get(tokenHash)
    if (!token || token.used || token.purpose !== purpose || token.expiresAt <= this.now()) return null
    token.used = true
    return token.userId
  }
}

export class InMemoryPasskeyRepository implements PasskeyRepository {
  private readonly passkeys: Passkey[] = []

  constructor(private readonly now: () => Date) {}

  async create(passkey: NewPasskey) {
    if (this.passkeys.some(({ credentialId }) => credentialId === passkey.credentialId)) throw new PasskeyAlreadyRegisteredError()
    const stored: Passkey = { ...passkey, id: randomUUID(), createdAt: this.now(), lastUsedAt: null }
    this.passkeys.push(stored)
    return { ...stored }
  }

  async findByCredentialId(credentialId: string) {
    const passkey = this.passkeys.find((stored) => stored.credentialId === credentialId)
    return passkey ? { ...passkey } : null
  }

  async listByUser(userId: string) {
    return this.passkeys.filter((passkey) => passkey.userId === userId).map((passkey) => ({ ...passkey }))
  }

  async recordUse(id: string, { counter, backedUp, usedAt }: { counter: number; backedUp: boolean; usedAt: Date }) {
    const passkey = this.passkeys.find((stored) => stored.id === id)
    if (passkey) Object.assign(passkey, { counter, backedUp, lastUsedAt: usedAt })
  }

  async delete(userId: string, id: string) {
    const index = this.passkeys.findIndex((passkey) => passkey.id === id && passkey.userId === userId)
    if (index === -1) return false
    this.passkeys.splice(index, 1)
    return true
  }
}

export class InMemoryWebAuthnChallengeRepository implements WebAuthnChallengeRepository {
  private readonly challenges = new Map<string, StoredChallenge & { ceremony: WebAuthnCeremony; expiresAt: Date }>()

  constructor(private readonly now: () => Date) {}

  async create(challenge: StoredChallenge & { ceremony: WebAuthnCeremony; expiresAt: Date }) {
    const id = randomUUID()
    this.challenges.set(id, challenge)
    return id
  }

  async consume(id: string, ceremony: WebAuthnCeremony) {
    const stored = this.challenges.get(id)
    if (!stored || stored.ceremony !== ceremony || stored.expiresAt <= this.now()) return null
    this.challenges.delete(id)
    return { challenge: stored.challenge, userId: stored.userId }
  }
}

/** Accepts exactly one token, so tests can tell a passed check from a failed one. */
export class FakeCaptchaVerifier implements CaptchaVerifier {
  static readonly VALID_TOKEN = 'valid-captcha-token'

  async verify(token: string) {
    return token === FakeCaptchaVerifier.VALID_TOKEN
  }
}

/** Stands in for Google: codes registered with willAccept swap for their profile; any other code fails. */
export class FakeGoogleSignIn implements GoogleSignIn {
  private readonly profiles = new Map<string, GoogleProfile>()

  willAccept(code: string, profile: GoogleProfile) {
    this.profiles.set(code, profile)
  }

  async exchangeCode(code: string) {
    const profile = this.profiles.get(code)
    if (!profile) throw new GoogleSignInError()
    return profile
  }
}

/** Collects sent emails instead of sending them. */
export class RecordingEmailSender implements EmailSender {
  readonly outbox: EmailMessage[] = []

  async send(message: EmailMessage) {
    this.outbox.push(message)
  }
}
