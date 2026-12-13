import { buildClubRouter } from './modules/clubs/clubRoutes'
import { buildReviewRouter } from './modules/reviews/reviewRoutes'
import type { ReviewService } from './modules/reviews/reviewService'
import type { ClubService } from './modules/clubs/clubService'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import type { AssistantService } from './modules/assistant/assistantService'
import { buildAssistantRouter } from './modules/assistant/assistantRoutes'
import type { AuthService } from './modules/auth/authService'
import { buildAuthRouter } from './modules/auth/authRoutes'
import { buildPasskeyRouter } from './modules/auth/passkeyRoutes'
import type { PasskeyService } from './modules/auth/passkeyService'
import type { SessionCookieSettings } from './modules/auth/sessionCookie'
import type { TokenService } from './modules/auth/tokenService'
import { buildBookingRouter } from './modules/bookings/bookingRoutes'
import type { BookingService } from './modules/bookings/bookingService'
import { buildInsightsRouter } from './modules/insights/insightsRoutes'
import type { InsightsService } from './modules/insights/insightsService'
import { buildNotificationRouter } from './modules/notifications/notificationRoutes'
import type { PgNotificationRepository } from './modules/notifications/pgNotificationRepository'
import { buildSettingsRouter } from './modules/settings/settingsRoutes'
import type { SettingsService } from './modules/settings/settingsService'
import { buildSplitRouter } from './modules/splits/splitRoutes'
import type { SplitService } from './modules/splits/splitService'
import { buildEventRouter } from './modules/events/eventRoutes'
import type { EventService } from './modules/events/eventService'
import { TooManyRequestsError } from './shared/errors'
import { errorHandler, notFoundHandler } from './shared/http/errorHandler'
import { rejectCrossSiteWrites } from './shared/http/rejectCrossSiteWrites'

export interface RateLimitSettings {
  windowMs: number
  /** Per client, per window, for login, sign-up and email-sending routes. */
  authRequests: number
  /** Per client, per window, for the whole API. */
  apiRequests: number
  /** Per client, per window, for routes that change data (add an event, book, ...). Defaults to apiRequests. */
  writeRequests?: number
}

export interface AppDependencies {
  authService: AuthService
  passkeyService: PasskeyService
  /** Events, venues and cities. Left out by tests that only exercise sign-in. */
  eventService?: EventService
  bookingService?: BookingService
  splitService?: SplitService
  settingsService?: SettingsService
  notifications?: PgNotificationRepository
  insightsService?: InsightsService
  assistantService?: AssistantService
  clubService?: ClubService
  reviewService?: ReviewService
  tokens: TokenService
  /** The frontend's origin(s): allowed to call the API with the session cookie. */
  corsOrigin: string | string[]
  sessionCookie: SessionCookieSettings
  rateLimits: RateLimitSettings
  /** Resolves true when the database answers; used by the health check. */
  checkDatabase: () => Promise<boolean>
  /** Set when running behind a proxy or load balancer so client IPs are read correctly. */
  trustProxy?: boolean | number | string
}

function limiter(windowMs: number, limit: number) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new TooManyRequestsError()),
  })
}

/** Builds the Express application. Kept free of I/O so tests can create it with in-memory stores. */
export function createApp(deps: AppDependencies) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', deps.trustProxy ?? false)

  app.use(helmet())
  app.use(compression())
  const frontendOrigins = ([] as string[]).concat(deps.corsOrigin)
  app.use(cors({ origin: frontendOrigins, credentials: true }))
  app.use(rejectCrossSiteWrites(frontendOrigins))
  app.use(cookieParser())

  // Stripe signs the exact bytes it sends, so its webhook reads the raw body, before the JSON parser. No session: the signature is the check.
  const bookingService = deps.bookingService
  if (bookingService) {
    app.post('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
      await bookingService.handlePaymentWebhook(body, req.get('stripe-signature') ?? '')
      res.json({ received: true })
    })
  }

  app.use(express.json({ limit: '10kb' }))

  app.get('/api/health', async (_req, res) => {
    const databaseUp = await deps.checkDatabase().catch(() => false)
    res.status(databaseUp ? 200 : 503).json({ status: databaseUp ? 'ok' : 'unavailable', database: databaseUp ? 'up' : 'down' })
  })

  const { windowMs, authRequests, apiRequests } = deps.rateLimits
  app.use('/api', limiter(windowMs, apiRequests))
  // One budget for every route that takes credentials, password or passkey.
  const credentialLimiter = limiter(windowMs, authRequests)
  app.use(
    '/api/auth/passkeys',
    buildPasskeyRouter({ passkeyService: deps.passkeyService, tokens: deps.tokens, credentialLimiter, sessionCookie: deps.sessionCookie }),
  )
  app.use(
    '/api/auth',
    buildAuthRouter({ authService: deps.authService, tokens: deps.tokens, credentialLimiter, sessionCookie: deps.sessionCookie }),
  )

  const writeLimiter = limiter(windowMs, deps.rateLimits.writeRequests ?? apiRequests)
  if (deps.settingsService) {
    app.use('/api/me', buildSettingsRouter({ settingsService: deps.settingsService, tokens: deps.tokens, writeLimiter, credentialLimiter }))
  }
  if (deps.assistantService) {
    app.use('/api/assistant', buildAssistantRouter({ assistantService: deps.assistantService, tokens: deps.tokens, writeLimiter }))
  }
  if (deps.eventService) app.use('/api', buildEventRouter({ eventService: deps.eventService, tokens: deps.tokens, writeLimiter }))
  if (deps.clubService) app.use('/api', buildClubRouter({ clubService: deps.clubService, tokens: deps.tokens }))
  if (deps.reviewService) app.use('/api', buildReviewRouter({ reviewService: deps.reviewService, tokens: deps.tokens, writeLimiter }))
  if (deps.notifications) {
    app.use('/api/notifications', buildNotificationRouter({ notifications: deps.notifications, tokens: deps.tokens, writeLimiter }))
  }
  if (deps.insightsService) app.use('/api', buildInsightsRouter({ insightsService: deps.insightsService, tokens: deps.tokens, writeLimiter }))
  if (deps.splitService) app.use('/api/splits', buildSplitRouter({ splitService: deps.splitService, tokens: deps.tokens, writeLimiter }))
  if (deps.bookingService) app.use('/api', buildBookingRouter({ bookingService: deps.bookingService, tokens: deps.tokens, writeLimiter }))

  app.use(notFoundHandler)
  app.use(errorHandler)
  return app
}
