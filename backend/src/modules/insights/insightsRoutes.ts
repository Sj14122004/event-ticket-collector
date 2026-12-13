import { Router, type RequestHandler, type Response } from 'express'
import { NotFoundError } from '../../shared/errors'
import { requireAuth } from '../auth/requireAuth'
import type { TokenClaims, TokenService } from '../auth/tokenService'
import { CONTESTS, type Contest, type InsightsService } from './insightsService'

export interface InsightsRouterDependencies {
  insightsService: InsightsService
  tokens: TokenService
  writeLimiter: RequestHandler
}

const userIdOf = (res: Response) => (res.locals.auth as TokenClaims).userId
const isContest = (value: string): value is Contest => (CONTESTS as readonly string[]).includes(value)

/** /api/rewards, /api/perks and /api/analytics. Every route needs a session and shows only the user's own data. */
export function buildInsightsRouter({ insightsService, tokens, writeLimiter }: InsightsRouterDependencies): Router {
  const router = Router()
  router.use(requireAuth(tokens))

  router.get('/rewards', async (_req, res) => {
    res.json({ rewards: await insightsService.rewards(userIdOf(res)) })
  })

  router.get('/perks', async (_req, res) => {
    res.json({ perks: await insightsService.perks(userIdOf(res)) })
  })

  router.post('/perks/:contest/enter', writeLimiter, async (req, res) => {
    if (!isContest(req.params.contest)) throw new NotFoundError('That contest was not found.')
    res.json({ perks: await insightsService.enter(userIdOf(res), req.params.contest) })
  })

  router.get('/analytics', async (_req, res) => {
    res.json({ analytics: await insightsService.analytics(userIdOf(res)) })
  })

  return router
}
