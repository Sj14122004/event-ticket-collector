import request from 'supertest'
import { createApp, type RateLimitSettings } from '../../src/app'
import { asha, createAuthHarness } from './authServiceHarness'

interface TestAppOptions {
  rateLimits?: RateLimitSettings
  checkDatabase?: () => Promise<boolean>
}

/** The real Express app wired to an AuthService on in-memory stores. */
export function createTestApp(options: TestAppOptions = {}) {
  const harness = createAuthHarness()
  const app = createApp({
    authService: harness.service,
    tokens: harness.tokens,
    corsOrigin: 'http://localhost:5173',
    rateLimits: options.rateLimits ?? { windowMs: 60_000, authRequests: 1000, apiRequests: 1000 },
    checkDatabase: options.checkDatabase ?? (async () => true),
  })
  return { ...harness, app, api: request(app) }
}

export async function createTestAppWithAsha(options: TestAppOptions = {}) {
  const testApp = createTestApp(options)
  const { user, token } = await testApp.service.register(asha)
  return { ...testApp, ashaId: user.id, ashaToken: token }
}
