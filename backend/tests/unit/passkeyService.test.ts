import { randomBytes } from 'node:crypto'
import { PASSKEY_CHALLENGE_LIFETIME_MINUTES } from '../../src/modules/auth/passkeyService'
import {
  NotFoundError,
  PasskeyChallengeExpiredError,
  PasskeyNotVerifiedError,
  PasskeySignInError,
} from '../../src/shared/errors'
import { createAuthHarness, TEST_RELYING_PARTY } from '../support/authServiceHarness'
import { type CeremonyOverrides, SoftwareAuthenticator } from '../support/softwareAuthenticator'

const ORIGIN = TEST_RELYING_PARTY.origins[0]
const CHALLENGE_LIFETIME_MS = PASSKEY_CHALLENGE_LIFETIME_MINUTES * 60_000
const DAY = 24 * 60 * 60_000

// Failed checks are logged for whoever runs the server; keep test output clean.
beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}))
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

async function setUp() {
  const harness = createAuthHarness()
  const { passkeyService } = harness
  const user = await harness.users.create({ name: 'Asha Rao', email: 'asha@example.com', passwordHash: null })
  const ravi = await harness.users.create({ name: 'Ravi Shah', email: 'ravi@example.com', passwordHash: null })
  const device = new SoftwareAuthenticator(ORIGIN)

  const savePasskey = async (name = 'Laptop', authenticator = device, overrides: CeremonyOverrides = {}) => {
    const { challengeId, options } = await passkeyService.startRegistration(user.id)
    return passkeyService.finishRegistration(user.id, { challengeId, response: authenticator.createCredential(options, overrides), name })
  }
  const signIn = async (authenticator = device, overrides: Parameters<SoftwareAuthenticator['getAssertion']>[1] = {}) => {
    const { challengeId, options } = await passkeyService.startLogin()
    return passkeyService.finishLogin(challengeId, authenticator.getAssertion(options, overrides))
  }
  return { ...harness, user, ravi, device, savePasskey, signIn }
}

describe('PasskeyService: saving a passkey', () => {
  it('asks for a discoverable, user-verified passkey for this site and this user', async () => {
    const { passkeyService, user } = await setUp()

    const { challengeId, options } = await passkeyService.startRegistration(user.id)

    expect(challengeId).toEqual(expect.any(String))
    expect(options).toMatchObject({
      rp: { id: TEST_RELYING_PARTY.id, name: TEST_RELYING_PARTY.name },
      user: { name: 'asha@example.com', displayName: 'Asha Rao' },
      attestation: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      excludeCredentials: [],
    })
    expect(options.challenge.length).toBeGreaterThanOrEqual(43) // at least 32 random bytes
  })

  it('saves the passkey and lists it for its owner only', async () => {
    const { passkeyService, user, ravi, savePasskey } = await setUp()

    const saved = await savePasskey('Laptop')

    expect(saved).toEqual({ id: expect.any(String), name: 'Laptop', createdAt: expect.any(Date), lastUsedAt: null, synced: false })
    await expect(passkeyService.list(user.id)).resolves.toEqual([saved])
    await expect(passkeyService.list(ravi.id)).resolves.toEqual([])
  })

  it('keeps several passkeys per user, and tells the browser which ones it already has', async () => {
    const { passkeyService, user, device, savePasskey } = await setUp()

    await savePasskey('Laptop')
    await savePasskey('Phone', new SoftwareAuthenticator(ORIGIN))

    expect((await passkeyService.list(user.id)).map(({ name }) => name)).toEqual(['Laptop', 'Phone'])
    const { options } = await passkeyService.startRegistration(user.id)
    expect(options.excludeCredentials?.map(({ id }) => id)).toContain(device.credentials[0].id)
  })

  it('marks a passkey that syncs between devices', async () => {
    const { savePasskey } = await setUp()
    await expect(savePasskey('iPhone', new SoftwareAuthenticator(ORIGIN, { synced: true }))).resolves.toMatchObject({ synced: true })
  })

  it('names a passkey "Passkey" when no name is given', async () => {
    const { savePasskey } = await setUp()
    await expect(savePasskey('   ')).resolves.toMatchObject({ name: 'Passkey' })
  })

  it.each<[string, CeremonyOverrides]>([
    ['made on another website', { origin: 'https://evil.test' }],
    ['scoped to another site', { rpId: 'evil.test' }],
    ['answering a different challenge', { challenge: randomBytes(32).toString('base64url') }],
  ])('refuses a passkey %s', async (_case, overrides) => {
    const { passkeyService, user, savePasskey } = await setUp()

    await expect(savePasskey('Laptop', undefined, overrides)).rejects.toBeInstanceOf(PasskeyNotVerifiedError)
    await expect(passkeyService.list(user.id)).resolves.toEqual([])
  })

  it('accepts each challenge only once', async () => {
    const { passkeyService, user } = await setUp()
    const { challengeId, options } = await passkeyService.startRegistration(user.id)
    await passkeyService.finishRegistration(user.id, { challengeId, response: new SoftwareAuthenticator(ORIGIN).createCredential(options), name: 'A' })

    await expect(
      passkeyService.finishRegistration(user.id, { challengeId, response: new SoftwareAuthenticator(ORIGIN).createCredential(options), name: 'B' }),
    ).rejects.toBeInstanceOf(PasskeyChallengeExpiredError)
  })

  it(`refuses a challenge after ${PASSKEY_CHALLENGE_LIFETIME_MINUTES} minutes`, async () => {
    const { passkeyService, user, device, advanceTime } = await setUp()
    const { challengeId, options } = await passkeyService.startRegistration(user.id)
    advanceTime(CHALLENGE_LIFETIME_MS + 1)

    await expect(passkeyService.finishRegistration(user.id, { challengeId, response: device.createCredential(options), name: 'Laptop' })).rejects.toBeInstanceOf(
      PasskeyChallengeExpiredError,
    )
  })

  it('refuses a challenge that was issued to someone else', async () => {
    const { passkeyService, user, ravi, device } = await setUp()
    const { challengeId, options } = await passkeyService.startRegistration(ravi.id)

    await expect(passkeyService.finishRegistration(user.id, { challengeId, response: device.createCredential(options), name: 'Laptop' })).rejects.toBeInstanceOf(
      PasskeyChallengeExpiredError,
    )
    await expect(passkeyService.list(user.id)).resolves.toEqual([])
  })

  it('refuses a sign-in challenge', async () => {
    const { passkeyService, user, device } = await setUp()
    const { challengeId } = await passkeyService.startLogin()
    const { options } = await passkeyService.startRegistration(user.id)

    await expect(passkeyService.finishRegistration(user.id, { challengeId, response: device.createCredential(options), name: 'Laptop' })).rejects.toBeInstanceOf(
      PasskeyChallengeExpiredError,
    )
  })
})

describe('PasskeyService: signing in with a passkey', () => {
  it('lets the browser offer any passkey saved for this site, and asks for user verification', async () => {
    const { passkeyService } = await setUp()

    const { challengeId, options } = await passkeyService.startLogin()

    expect(challengeId).toEqual(expect.any(String))
    expect(options).toMatchObject({ rpId: TEST_RELYING_PARTY.id, userVerification: 'required' })
    expect(options.allowCredentials ?? []).toEqual([])
  })

  it('signs the owner in for 30 days and records when the passkey was used', async () => {
    const { passkeyService, tokens, user, savePasskey, signIn, advanceTime } = await setUp()
    await savePasskey('Laptop')
    advanceTime(60_000)

    const result = await signIn()

    expect(result.user).toEqual({ id: user.id, name: 'Asha Rao', email: 'asha@example.com', role: 'user' })
    expect(tokens.verify(result.token)?.userId).toBe(user.id)
    const [passkey] = await passkeyService.list(user.id)
    expect(passkey.lastUsedAt).toEqual(new Date('2026-12-13T10:01:00Z'))

    jest.useFakeTimers({ now: Date.now() + 7 * DAY }) // a week on, the session still holds
    expect(tokens.verify(result.token)).not.toBeNull()
  })

  it('works again and again with an authenticator that does not count signatures', async () => {
    const { savePasskey, signIn } = await setUp()
    const device = new SoftwareAuthenticator(ORIGIN, { countsSignatures: false })
    await savePasskey('Security key', device)

    await signIn(device)
    await expect(signIn(device)).resolves.toMatchObject({ user: { email: 'asha@example.com' } })
  })

  it('refuses a passkey it does not know', async () => {
    const { signIn } = await setUp()
    const stranger = new SoftwareAuthenticator(ORIGIN)
    stranger.addKey(randomBytes(16).toString('base64url'), 'someone')

    await expect(signIn(stranger)).rejects.toBeInstanceOf(PasskeySignInError)
  })

  it('refuses a signature made with a different key, even for a real credential id', async () => {
    const { device, savePasskey, signIn } = await setUp()
    await savePasskey('Laptop')
    const { id, userHandle } = device.credentials[0]
    const impostor = new SoftwareAuthenticator(ORIGIN)
    impostor.addKey(id, userHandle)

    await expect(signIn(impostor)).rejects.toBeInstanceOf(PasskeySignInError)
  })

  it.each<[string, CeremonyOverrides]>([
    ['from another website', { origin: 'https://evil.test' }],
    ['for another site', { rpId: 'evil.test' }],
    ['answering a different challenge', { challenge: randomBytes(32).toString('base64url') }],
  ])('refuses a sign-in %s', async (_case, overrides) => {
    const { savePasskey, signIn } = await setUp()
    await savePasskey('Laptop')

    await expect(signIn(undefined, overrides)).rejects.toBeInstanceOf(PasskeySignInError)
  })

  it('refuses a passkey whose user handle names someone else', async () => {
    const { ravi, savePasskey, signIn } = await setUp()
    await savePasskey('Laptop')

    await expect(signIn(undefined, { userHandle: Buffer.from(ravi.id).toString('base64url') })).rejects.toBeInstanceOf(PasskeySignInError)
  })

  it('refuses a cloned authenticator: the signature counter must keep going up', async () => {
    const { savePasskey, signIn } = await setUp()
    await savePasskey('Laptop')
    await signIn() // counter is now 1

    await expect(signIn(undefined, { counter: 1 })).rejects.toBeInstanceOf(PasskeySignInError)
  })

  it('accepts each sign-in challenge only once', async () => {
    const { passkeyService, device, savePasskey } = await setUp()
    await savePasskey('Laptop')
    const { challengeId, options } = await passkeyService.startLogin()
    await passkeyService.finishLogin(challengeId, device.getAssertion(options))

    await expect(passkeyService.finishLogin(challengeId, device.getAssertion(options))).rejects.toBeInstanceOf(PasskeyChallengeExpiredError)
  })

  it(`refuses a sign-in challenge after ${PASSKEY_CHALLENGE_LIFETIME_MINUTES} minutes`, async () => {
    const { passkeyService, device, savePasskey, advanceTime } = await setUp()
    await savePasskey('Laptop')
    const { challengeId, options } = await passkeyService.startLogin()
    advanceTime(CHALLENGE_LIFETIME_MS + 1)

    await expect(passkeyService.finishLogin(challengeId, device.getAssertion(options))).rejects.toBeInstanceOf(PasskeyChallengeExpiredError)
  })
})

describe('PasskeyService: managing passkeys', () => {
  it('removes a passkey, after which it no longer signs in', async () => {
    const { passkeyService, user, savePasskey, signIn } = await setUp()
    const saved = await savePasskey('Laptop')

    await passkeyService.remove(user.id, saved.id)

    await expect(passkeyService.list(user.id)).resolves.toEqual([])
    await expect(signIn()).rejects.toBeInstanceOf(PasskeySignInError)
  })

  it("will not remove someone else's passkey", async () => {
    const { passkeyService, user, ravi, savePasskey } = await setUp()
    const saved = await savePasskey('Laptop')

    await expect(passkeyService.remove(ravi.id, saved.id)).rejects.toBeInstanceOf(NotFoundError)
    await expect(passkeyService.list(user.id)).resolves.toHaveLength(1)
  })
})
