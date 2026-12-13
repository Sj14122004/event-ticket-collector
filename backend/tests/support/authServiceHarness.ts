import { AuthService } from '../../src/modules/auth/authService'
import { PasskeyService } from '../../src/modules/auth/passkeyService'
import { ScryptPasswordHasher } from '../../src/modules/auth/passwordHasher'
import { JwtTokenService } from '../../src/modules/auth/tokenService'
import {
  FakeCaptchaVerifier,
  FakeGoogleSignIn,
  InMemoryLoginFailureRepository,
  InMemoryOneTimeTokenRepository,
  InMemoryPasskeyRepository,
  InMemoryUserRepository,
  InMemoryWebAuthnChallengeRepository,
  RecordingEmailSender,
} from './inMemoryAuthStores'

export const TEST_APP_URL = 'https://encore.test'
export const TEST_JWT_SECRET = 'unit-test-secret-that-is-at-least-32-chars'
export const TEST_RELYING_PARTY = { id: 'encore.test', name: 'Encore', origins: [TEST_APP_URL] }

/** Builds an AuthService and a PasskeyService on in-memory stores, with a controllable clock. */
export function createAuthHarness() {
  let currentTime = new Date('2026-12-13T10:00:00Z')
  const now = () => new Date(currentTime)
  const users = new InMemoryUserRepository()
  const loginFailures = new InMemoryLoginFailureRepository()
  const oneTimeTokens = new InMemoryOneTimeTokenRepository(now)
  const emails = new RecordingEmailSender()
  const tokens = new JwtTokenService(TEST_JWT_SECRET)
  const google = new FakeGoogleSignIn()

  const service = new AuthService({
    users,
    loginFailures,
    oneTimeTokens,
    hasher: new ScryptPasswordHasher(),
    tokens,
    captcha: new FakeCaptchaVerifier(),
    emails,
    google,
    appUrl: TEST_APP_URL,
    now,
  })

  const passkeys = new InMemoryPasskeyRepository(now)
  const passkeyService = new PasskeyService({
    users,
    passkeys,
    challenges: new InMemoryWebAuthnChallengeRepository(now),
    tokens,
    relyingParty: TEST_RELYING_PARTY,
    now,
  })

  return {
    service,
    passkeyService,
    passkeys,
    users,
    oneTimeTokens,
    emails,
    tokens,
    google,
    advanceTime: (ms: number) => {
      currentTime = new Date(currentTime.getTime() + ms)
    },
  }
}

export const asha = { name: 'Asha Rao', email: 'asha@example.com', password: 'Encore@123' }
