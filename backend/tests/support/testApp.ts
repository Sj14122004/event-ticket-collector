import request from 'supertest'
import { createApp, type RateLimitSettings } from '../../src/app'
import type { AssistantService } from '../../src/modules/assistant/assistantService'
import { SESSION_COOKIE } from '../../src/modules/auth/sessionCookie'
import { asha, createAuthHarness } from './authServiceHarness'

interface TestAppOptions {
  rateLimits?: RateLimitSettings
  checkDatabase?: () => Promise<boolean>
  /** Mark the session cookie Secure, as on HTTPS. */
  secureCookies?: boolean
  assistantService?: AssistantService
}

type ResponseWithHeaders = { headers: Record<string, unknown> }

/** The Set-Cookie line for the session cookie in a response, or undefined. */
export function sessionSetCookie(res: ResponseWithHeaders): string | undefined {
  const cookies = (res.headers['set-cookie'] as string[] | undefined) ?? []
  return cookies.find((cookie) => cookie.startsWith(`${SESSION_COOKIE}=`))
}

/** "encore_session=<token>" from a response, ready to send back in a Cookie header. */
export function cookiePairFrom(res: ResponseWithHeaders): string {
  const cookie = sessionSetCookie(res)
  if (!cookie) throw new Error('The response set no session cookie')
  return cookie.split(';')[0]
}

/** The real Express app wired to an AuthService on in-memory stores. */
export function createTestApp(options: TestAppOptions = {}) {
  const harness = createAuthHarness()
  const app = createApp({
    authService: harness.service,
    passkeyService: harness.passkeyService,
    tokens: harness.tokens,
    corsOrigin: 'http://localhost:5173',
    rateLimits: options.rateLimits ?? { windowMs: 60_000, authRequests: 1000, apiRequests: 1000 },
    checkDatabase: options.checkDatabase ?? (async () => true),
    sessionCookie: { secure: options.secureCookies ?? false },
    assistantService: options.assistantService,
  })
  return { ...harness, app, api: request(app) }
}

export async function createTestAppWithAsha(options: TestAppOptions = {}) {
  const testApp = createTestApp(options)
  const { user, token } = await testApp.service.register(asha)
  return { ...testApp, ashaId: user.id, ashaCookie: `${SESSION_COOKIE}=${token}` }
}
