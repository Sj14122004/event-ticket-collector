import compression from 'compression'
import cors from 'cors'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import type { AuthService } from './modules/auth/authService'
import { buildAuthRouter } from './modules/auth/authRoutes'
import type { TokenService } from './modules/auth/tokenService'
import { TooManyRequestsError } from './shared/errors'
import { errorHandler, notFoundHandler } from './shared/http/errorHandler'

export interface RateLimitSettings {
  windowMs: number
  /** Per client, per window, for login, sign-up and email-sending routes. */
  authRequests: number
  /** Per client, per window, for the whole API. */
  apiRequests: number
}

export interface AppDependencies {
  authService: AuthService
  tokens: TokenService
  corsOrigin: string | string[]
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
  app.use(cors({ origin: deps.corsOrigin }))
  app.use(express.json({ limit: '10kb' }))

  app.get('/api/health', async (_req, res) => {
    const databaseUp = await deps.checkDatabase().catch(() => false)
    res.status(databaseUp ? 200 : 503).json({ status: databaseUp ? 'ok' : 'unavailable', database: databaseUp ? 'up' : 'down' })
  })

  const { windowMs, authRequests, apiRequests } = deps.rateLimits
  app.use('/api', limiter(windowMs, apiRequests))
  app.use('/api/auth', buildAuthRouter(deps.authService, deps.tokens, limiter(windowMs, authRequests)))

  app.use(notFoundHandler)
  app.use(errorHandler)
  return app
}
