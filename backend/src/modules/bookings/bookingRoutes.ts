import { Router, type RequestHandler } from 'express'
import { z } from 'zod'
import { parseInput } from '../../shared/http/validate'
import { requireAuth } from '../auth/requireAuth'
import type { TokenService } from '../auth/tokenService'
import { actorOf } from '../events/eventRoutes'
import { MAX_TICKETS_PER_BOOKING, type BookingService } from './bookingService'

const bookSchema = z.object({
  tickets: z
    .number({ error: 'Choose how many tickets.' })
    .int('Use a whole number.')
    .min(1, 'Book at least 1 ticket.')
    .max(MAX_TICKETS_PER_BOOKING, `Book ${MAX_TICKETS_PER_BOOKING} or fewer at a time.`),
  promoCode: z.string().trim().max(30, 'That promo code isn’t valid.').optional(),
})

export interface BookingRouterDependencies {
  bookingService: BookingService
  tokens: TokenService
  writeLimiter: RequestHandler
}

/** Booking, listing and cancelling. Every route needs a session. */
export function buildBookingRouter({ bookingService, tokens, writeLimiter }: BookingRouterDependencies): Router {
  const router = Router()
  router.use(requireAuth(tokens))

  router.post('/events/:id/book', writeLimiter, async (req, res) => {
    res.status(201).json({ booking: await bookingService.book(actorOf(res), req.params.id, parseInput(bookSchema, req.body)) })
  })

  router.get('/bookings/me', async (_req, res) => {
    res.json({ bookings: await bookingService.listMine(actorOf(res)) })
  })

  router.post('/bookings/:id/cancel', writeLimiter, async (req, res) => {
    res.json({ booking: await bookingService.cancel(actorOf(res), req.params.id) })
  })

  return router
}
