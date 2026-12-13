import { Router, type RequestHandler, type Response } from 'express'
import { NotFoundError } from '../../shared/errors'
import { requireAuth } from '../auth/requireAuth'
import type { TokenClaims, TokenService } from '../auth/tokenService'
import type { PgNotificationRepository } from './pgNotificationRepository'

const SHOWN = 30

export interface NotificationRouterDependencies {
  notifications: PgNotificationRepository
  tokens: TokenService
  writeLimiter: RequestHandler
}

const userIdOf = (res: Response) => (res.locals.auth as TokenClaims).userId

/** /api/notifications: only ever the signed-in user's own. */
export function buildNotificationRouter({ notifications, tokens, writeLimiter }: NotificationRouterDependencies): Router {
  const router = Router()
  router.use(requireAuth(tokens))

  router.get('/', async (_req, res) => {
    const userId = userIdOf(res)
    await notifications.addDueReminders(userId)
    res.json(await notifications.list(userId, SHOWN))
  })

  router.post('/read-all', writeLimiter, async (_req, res) => {
    await notifications.markAllRead(userIdOf(res))
    res.status(204).end()
  })

  router.post('/:id/read', writeLimiter, async (req, res) => {
    if (!(await notifications.markRead(req.params.id, userIdOf(res)))) throw new NotFoundError('That notification was not found.')
    res.status(204).end()
  })

  return router
}
