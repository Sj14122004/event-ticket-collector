import type { GoogleProfile } from '../../src/modules/auth/googleSignIn'
import { EmailTakenError, GoogleSignInError, InvalidCredentialsError } from '../../src/shared/errors'
import { asha, createAuthHarness } from '../support/authServiceHarness'

const DAY = 24 * 60 * 60 * 1000

const ashaOnGoogle: GoogleProfile = { googleId: 'google-sub-asha', email: 'asha@example.com', emailVerified: true, name: 'Asha Rao' }

/** A harness where Google accepts the code "google-code" for the given profile. */
function harnessWithGoogleCode(profile: GoogleProfile = ashaOnGoogle) {
  const harness = createAuthHarness()
  harness.google.willAccept('google-code', profile)
  return harness
}

describe('AuthService: continue with Google', () => {
  afterEach(() => jest.useRealTimers())

  it('creates an account for someone new and logs them in', async () => {
    const { service, users, tokens } = harnessWithGoogleCode()
    const result = await service.continueWithGoogle('google-code')

    expect(result.isNewAccount).toBe(true)
    expect(result.user).toEqual({ id: expect.any(String), name: 'Asha Rao', email: 'asha@example.com', role: 'user' })
    expect(tokens.verify(result.token)?.userId).toBe(result.user.id)
    await expect(users.findById(result.user.id)).resolves.toMatchObject({ googleId: 'google-sub-asha', passwordHash: null })
  })

  it('logs a returning Google user into the same account', async () => {
    const { service, google } = harnessWithGoogleCode()
    const first = await service.continueWithGoogle('google-code')
    google.willAccept('next-visit-code', ashaOnGoogle)

    const again = await service.continueWithGoogle('next-visit-code')
    expect(again).toMatchObject({ isNewAccount: false, user: { id: first.user.id } })
  })

  it('logs into an existing account with the same email, which then no longer has a password', async () => {
    // Google has proved who owns the email; a password set at sign-up never was, so it must stop working.
    const { service } = harnessWithGoogleCode()
    const { user } = await service.register(asha)

    const result = await service.continueWithGoogle('google-code')
    expect(result).toMatchObject({ isNewAccount: false, user: { id: user.id } })
    await expect(service.login({ email: asha.email, password: asha.password })).rejects.toBeInstanceOf(InvalidCredentialsError)
  })

  it('matches and stores the email in lower case', async () => {
    const { service, users } = harnessWithGoogleCode({ ...ashaOnGoogle, email: ' Asha@Example.COM ' })
    const result = await service.continueWithGoogle('google-code')

    expect(result.user.email).toBe('asha@example.com')
    await expect(users.findByEmail('asha@example.com')).resolves.not.toBeNull()
  })

  it('refuses an email Google has not verified, and creates nothing', async () => {
    const { service, users } = harnessWithGoogleCode({ ...ashaOnGoogle, emailVerified: false })

    await expect(service.continueWithGoogle('google-code')).rejects.toBeInstanceOf(GoogleSignInError)
    await expect(users.findByEmail('asha@example.com')).resolves.toBeNull()
  })

  it('refuses when the email already belongs to a different Google account', async () => {
    const { service, google } = harnessWithGoogleCode()
    await service.continueWithGoogle('google-code')
    google.willAccept('other-account-code', { ...ashaOnGoogle, googleId: 'google-sub-someone-else' })

    await expect(service.continueWithGoogle('other-account-code')).rejects.toBeInstanceOf(EmailTakenError)
  })

  it('fails when Google does not accept the code', async () => {
    const { service } = harnessWithGoogleCode()
    await expect(service.continueWithGoogle('made-up-code')).rejects.toBeInstanceOf(GoogleSignInError)
  })

  it('keeps remembered logins for 30 days, others for 1 day', async () => {
    const { service, google, tokens } = harnessWithGoogleCode()
    google.willAccept('second-code', ashaOnGoogle)
    const remembered = await service.continueWithGoogle('google-code', { rememberMe: true })
    const session = await service.continueWithGoogle('second-code')

    jest.useFakeTimers({ now: Date.now() + 2 * DAY })
    expect(tokens.verify(remembered.token)).not.toBeNull()
    expect(tokens.verify(session.token)).toBeNull()
  })
})
