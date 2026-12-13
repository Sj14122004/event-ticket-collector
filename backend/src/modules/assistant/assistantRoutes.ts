import { Router, type RequestHandler } from 'express'
import { z } from 'zod'
import { parseInput } from '../../shared/http/validate'
import { requireAuth } from '../auth/requireAuth'
import type { TokenService } from '../auth/tokenService'
import { actorOf } from '../events/eventRoutes'
import type { AssistantService } from './assistantService'

const askSchema = z.object({
  message: z.string({ error: 'Type a message.' }).trim().min(1, 'Type a message.').max(500, 'Use 500 characters or fewer.'),
})

export interface AssistantRouterDependencies {
  assistantService: AssistantService
  tokens: TokenService
  writeLimiter: RequestHandler
}

/** /api/assistant. Needs a session: answers can include the user's own tickets and rewards. */
export function buildAssistantRouter({ assistantService, tokens, writeLimiter }: AssistantRouterDependencies): Router {
  const router = Router()
  router.use(requireAuth(tokens))

  router.post('/', writeLimiter, async (req, res) => {
    const { message } = parseInput(askSchema, req.body)
    res.json({ reply: await assistantService.reply(actorOf(res), message) })
  })

  return router
}
