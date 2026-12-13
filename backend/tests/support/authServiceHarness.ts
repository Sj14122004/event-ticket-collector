import { AuthService } from '../../src/modules/auth/authService'
import { ScryptPasswordHasher } from '../../src/modules/auth/passwordHasher'
import { JwtTokenService } from '../../src/modules/auth/tokenService'
import {
  FakeCaptchaVerifier,
  FakeGoogleSignIn,
  InMemoryLoginFailureRepository,
  InMemoryOneTimeTokenRepository,
  InMemoryUserRepository,
  RecordingEmailSender,
} from './inMemoryAuthStores'

export const TEST_APP_URL = 'https://encore.test'
export const TEST_JWT_SECRET = 'unit-test-secret-that-is-at-least-32-chars'

/** Builds an AuthService on in-memory stores, with a controllable clock. */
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

  return {
    service,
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
