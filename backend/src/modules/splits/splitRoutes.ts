import { Router, type RequestHandler } from 'express'
import { z } from 'zod'
import { parseInput } from '../../shared/http/validate'
import { requireAuth } from '../auth/requireAuth'
import type { TokenService } from '../auth/tokenService'
import { actorOf } from '../events/eventRoutes'
import type { SplitService } from './splitService'

const createSplitSchema = z.object({
  eventId: z.uuid({ error: 'Choose an event.' }),
  seats: z.number({ error: 'Choose how many people.' }).int('Use a whole number.').min(2, 'A split needs at least 2 people.').max(10, 'Use 10 people or fewer.'),
  note: z.string().trim().max(200, 'Use 200 characters or fewer.').optional(),
})

export interface SplitRouterDependencies {
  splitService: SplitService
  tokens: TokenService
  writeLimiter: RequestHandler
}

/** /api/splits. Every route needs a session. */
export function buildSplitRouter({ splitService, tokens, writeLimiter }: SplitRouterDependencies): Router {
  const router = Router()
  router.use(requireAuth(tokens))

  router.get('/', async (_req, res) => {
    res.json({ events: await splitService.listOpenByEvent(actorOf(res)) })
  })

  router.get('/mine', async (_req, res) => {
    res.json({ splits: await splitService.listMine(actorOf(res)) })
  })

  router.post('/', writeLimiter, async (req, res) => {
    res.status(201).json({ split: await splitService.create(actorOf(res), parseInput(createSplitSchema, req.body)) })
  })

  router.post('/:id/join', writeLimiter, async (req, res) => {
    res.json({ split: await splitService.join(actorOf(res), req.params.id) })
  })

  router.post('/:id/leave', writeLimiter, async (req, res) => {
    res.json({ split: await splitService.leave(actorOf(res), req.params.id) })
  })

  router.delete('/:id', writeLimiter, async (req, res) => {
    await splitService.close(actorOf(res), req.params.id)
    res.status(204).end()
  })

  return router
}
