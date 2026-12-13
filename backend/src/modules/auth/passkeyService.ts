import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server'
import { isoBase64URL, isoUint8Array } from '@simplewebauthn/server/helpers'
import { type AuthResult, toPublicUser } from './authService'
import type { Passkey, PasskeyRepository, User, UserRepository, WebAuthnChallengeRepository } from './repositories'
import type { TokenService } from './tokenService'
import { withListedAdminRole } from './adminList'
import {
  NotFoundError,
  PasskeyChallengeExpiredError,
  PasskeyNotVerifiedError,
  PasskeySignInError,
  UnauthorizedError,
} from '../../shared/errors'

export const PASSKEY_CHALLENGE_LIFETIME_MINUTES = 5
const CHALLENGE_LIFETIME_MS = PASSKEY_CHALLENGE_LIFETIME_MINUTES * 60_000
export const PASSKEY_NAME_MAX_LENGTH = 60
const DEFAULT_PASSKEY_NAME = 'Passkey'

/** The site passkeys belong to. The browser only offers a passkey on its own RP ID and origins. */
export interface RelyingParty {
  /** The domain, without scheme or port: "localhost", "encore.example.com". */
  id: string
  /** Shown by the browser when saving the passkey. */
  name: string
  /** Every origin the frontend is served from: "https://encore.example.com". */
  origins: string[]
}

export interface PasskeyServiceDependencies {
  users: UserRepository
  passkeys: PasskeyRepository
  challenges: WebAuthnChallengeRepository
  tokens: TokenService
  relyingParty: RelyingParty
  /** Emails of the accounts that are admins (lower case). */
  adminEmails?: readonly string[]
  now?: () => Date
}

/** A step of a passkey ceremony: options for the browser, and the id of the challenge inside them. */
export interface CeremonyStart<Options> {
  challengeId: string
  options: Options
}

/** What the account page shows about a passkey. */
export interface PasskeySummary {
  id: string
  name: string
  createdAt: Date
  lastUsedAt: Date | null
  /** Saved to a password manager that syncs it between devices. */
  synced: boolean
}

const toSummary = ({ id, name, createdAt, lastUsedAt, backedUp }: Passkey): PasskeySummary => ({ id, name, createdAt, lastUsedAt, synced: backedUp })

/** The WebAuthn user handle: the account id as 16 bytes, so the authenticator learns nothing personal. */
const userHandleFor = (userId: string) => isoUint8Array.fromHex(userId.replace(/-/g, ''))

const cleanName = (name: string | undefined) => name?.trim().slice(0, PASSKEY_NAME_MAX_LENGTH) || DEFAULT_PASSKEY_NAME

/**
 * Passkeys (WebAuthn): saving them to an account, signing in with them, and managing them.
 * Every response is checked against a single-use, short-lived challenge, the expected origins and
 * RP ID, and the saved public key; the browser never sends anything secret.
 */
export class PasskeyService {
  private readonly deps: PasskeyServiceDependencies

  constructor(deps: PasskeyServiceDependencies) {
    this.deps = deps
  }

  async startRegistration(userId: string): Promise<CeremonyStart<PublicKeyCredentialCreationOptionsJSON>> {
    const user = await this.requireUser(userId)
    const existing = await this.deps.passkeys.listByUser(user.id)
    const { relyingParty } = this.deps
    const options = await generateRegistrationOptions({
      rpName: relyingParty.name,
      rpID: relyingParty.id,
      userID: userHandleFor(user.id),
      userName: user.email,
      userDisplayName: user.name,
      attestationType: 'none',
      // The browser refuses to save a second passkey on an authenticator that already has one here.
      excludeCredentials: existing.map(({ credentialId, transports }) => ({ id: credentialId, transports })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      timeout: CHALLENGE_LIFETIME_MS,
    })
    const challengeId = await this.deps.challenges.create({
      challenge: options.challenge,
      ceremony: 'registration',
      userId: user.id,
      expiresAt: this.challengeExpiry(),
    })
    return { challengeId, options }
  }

  async finishRegistration(
    userId: string,
    { challengeId, response, name }: { challengeId: string; response: RegistrationResponseJSON; name?: string },
  ): Promise<PasskeySummary> {
    const stored = await this.deps.challenges.consume(challengeId, 'registration')
    if (!stored || stored.userId !== userId) throw new PasskeyChallengeExpiredError()

    const { relyingParty } = this.deps
    const verification = await this.verify('Passkey registration', PasskeyNotVerifiedError, () =>
      verifyRegistrationResponse({
        response,
        expectedChallenge: stored.challenge,
        expectedOrigin: relyingParty.origins,
        expectedRPID: relyingParty.id,
        requireUserVerification: true,
      }),
    )
    if (!verification.verified || !verification.registrationInfo) throw new PasskeyNotVerifiedError()

    const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo
    const passkey = await this.deps.passkeys.create({
      userId,
      credentialId: credential.id,
      publicKey: credential.publicKey,
      counter: credential.counter,
      transports: credential.transports ?? [],
      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
      name: cleanName(name),
    })
    return toSummary(passkey)
  }

  /** No allowCredentials: the browser offers whichever passkeys it holds for this site. */
  async startLogin(): Promise<CeremonyStart<PublicKeyCredentialRequestOptionsJSON>> {
    const options = await generateAuthenticationOptions({
      rpID: this.deps.relyingParty.id,
      userVerification: 'required',
      timeout: CHALLENGE_LIFETIME_MS,
    })
    const challengeId = await this.deps.challenges.create({
      challenge: options.challenge,
      ceremony: 'authentication',
      userId: null,
      expiresAt: this.challengeExpiry(),
    })
    return { challengeId, options }
  }

  /** Passkey sign-ins are remembered for 30 days, like Google ones: the device itself is the proof. */
  async finishLogin(challengeId: string, response: AuthenticationResponseJSON): Promise<AuthResult> {
    const stored = await this.deps.challenges.consume(challengeId, 'authentication')
    if (!stored) throw new PasskeyChallengeExpiredError()

    const passkey = await this.deps.passkeys.findByCredentialId(response.id)
    const user = passkey ? await this.deps.users.findById(passkey.userId) : null
    if (!passkey || !user) throw new PasskeySignInError()
    // A discoverable passkey also says whose it is; that must be the account the credential belongs to.
    if (response.response.userHandle !== isoBase64URL.fromBuffer(userHandleFor(user.id))) throw new PasskeySignInError()

    const { relyingParty } = this.deps
    const verification = await this.verify('Passkey sign-in', PasskeySignInError, () =>
      verifyAuthenticationResponse({
        response,
        expectedChallenge: stored.challenge,
        expectedOrigin: relyingParty.origins,
        expectedRPID: relyingParty.id,
        credential: { id: passkey.credentialId, publicKey: new Uint8Array(passkey.publicKey), counter: passkey.counter, transports: passkey.transports },
        requireUserVerification: true,
      }),
    )
    if (!verification.verified) throw new PasskeySignInError()

    const { newCounter, credentialBackedUp } = verification.authenticationInfo
    await this.deps.passkeys.recordUse(passkey.id, { counter: newCounter, backedUp: credentialBackedUp, usedAt: this.now() })
    const signedIn = await withListedAdminRole(user, this.deps.adminEmails ?? [], this.deps.users)
    return { token: this.deps.tokens.issue(signedIn, { length: 'month' }), user: toPublicUser(signedIn), sessionLength: 'month' }
  }

  async list(userId: string): Promise<PasskeySummary[]> {
    return (await this.deps.passkeys.listByUser(userId)).map(toSummary)
  }

  async remove(userId: string, passkeyId: string): Promise<void> {
    if (!(await this.deps.passkeys.delete(userId, passkeyId))) throw new NotFoundError('That passkey was not found.')
  }

  /**
   * Runs a SimpleWebAuthn check. It throws on a bad response (wrong origin, RP ID or challenge,
   * bad signature, counter gone backwards); that becomes the user-facing error, and the reason is
   * logged, since a wrong RP_ID or RP_ORIGIN setting shows up here first.
   */
  private async verify<T>(what: string, Failure: new () => Error, check: () => Promise<T>): Promise<T> {
    try {
      return await check()
    } catch (error) {
      console.warn(`${what} failed: ${error instanceof Error ? error.message : String(error)}`)
      throw new Failure()
    }
  }

  private async requireUser(userId: string): Promise<User> {
    const user = await this.deps.users.findById(userId)
    if (!user) throw new UnauthorizedError()
    return user
  }

  private challengeExpiry(): Date {
    return new Date(this.now().getTime() + CHALLENGE_LIFETIME_MS)
  }

  private now(): Date {
    return this.deps.now ? this.deps.now() : new Date()
  }
}
