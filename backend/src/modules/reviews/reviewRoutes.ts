import { Router, type RequestHandler } from 'express'
import { z } from 'zod'
import { parseInput } from '../../shared/http/validate'
import { requireAuth } from '../auth/requireAuth'
import type { TokenService } from '../auth/tokenService'
import { actorOf } from '../events/eventRoutes'
import type { ReviewService, ReviewTarget } from './reviewService'

const reviewSchema = z.object({
  rating: z.number({ error: 'Pick 1 to 5 stars.' }).int('Pick 1 to 5 stars.').min(1, 'Pick 1 to 5 stars.').max(5, 'Pick 1 to 5 stars.'),
  comment: z.string().trim().max(1000, 'Use 1000 characters or fewer.').default(''),
})

/** GET and PUT /api/events/:id/reviews and /api/clubs/:id/reviews. Need a session. */
export function buildReviewRouter({ reviewService, tokens, writeLimiter }: { reviewService: ReviewService; tokens: TokenService; writeLimiter: RequestHandler }): Router {
  const router = Router()

  const paths = { event: '/events/:id/reviews', club: '/clubs/:id/reviews' } as const
  for (const kind of ['event', 'club'] as const) {
    const target = (id: string): ReviewTarget => ({ kind, id })

    router.get(paths[kind], requireAuth(tokens), async (req, res) => {
      res.json(await reviewService.list(actorOf(res), target(req.params.id)))
    })

    router.put(paths[kind], requireAuth(tokens), writeLimiter, async (req, res) => {
      const review = await reviewService.write(actorOf(res), target(req.params.id), parseInput(reviewSchema, req.body))
      res.json({ review })
    })
  }

  return router
}
