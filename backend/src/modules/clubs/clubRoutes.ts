import { Router } from 'express'
import { parseInput } from '../../shared/http/validate'
import { requireAuth } from '../auth/requireAuth'
import type { TokenService } from '../auth/tokenService'
import { actorOf } from '../events/eventRoutes'
import { cityFilterSchema } from '../events/eventSchemas'
import type { ClubService } from './clubService'

/** GET /api/clubs?city=: dance clubs with their upcoming nights. Needs a session. */
export function buildClubRouter({ clubService, tokens }: { clubService: ClubService; tokens: TokenService }): Router {
  const router = Router()
  router.use(requireAuth(tokens))

  router.get('/clubs', async (req, res) => {
    res.json({ clubs: await clubService.list(actorOf(res), parseInput(cityFilterSchema, req.query)) })
  })

  return router
}
