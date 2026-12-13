import { Router, type RequestHandler, type Response } from 'express'
import { parseInput } from '../../shared/http/validate'
import { requireAuth } from '../auth/requireAuth'
import type { TokenClaims, TokenService } from '../auth/tokenService'
import { addSeatsSchema, cityFilterSchema, createEventSchema, eventSearchSchema, nearbySchema, updateEventSchema } from './eventSchemas'
import type { EventService } from './eventService'
import type { Actor } from './eventTypes'

export interface EventRouterDependencies {
  eventService: EventService
  tokens: TokenService
  /** Rate limit for routes that change data. */
  writeLimiter: RequestHandler
}

/** The signed-in user, from the claims requireAuth stored. */
export const actorOf = (res: Response): Actor => {
  const { userId, role } = res.locals.auth as TokenClaims
  return { id: userId, role }
}

/** /api/events, /api/venues and /api/cities. Every route needs a session. */
export function buildEventRouter({ eventService, tokens, writeLimiter }: EventRouterDependencies): Router {
  const router = Router()
  router.use(requireAuth(tokens))

  router.get('/events', async (req, res) => {
    res.json({ events: await eventService.listUpcoming(actorOf(res), parseInput(cityFilterSchema, req.query)) })
  })

  router.get('/events/search', async (req, res) => {
    res.json({ events: await eventService.search(actorOf(res), parseInput(eventSearchSchema, req.query)) })
  })

  router.get('/events/:id', async (req, res) => {
    res.json({ event: await eventService.get(actorOf(res), req.params.id) })
  })

  router.post('/events', writeLimiter, async (req, res) => {
    res.status(201).json({ event: await eventService.create(actorOf(res), parseInput(createEventSchema, req.body)) })
  })

  router.put('/events/:id', writeLimiter, async (req, res) => {
    res.json({ event: await eventService.update(actorOf(res), req.params.id, parseInput(updateEventSchema, req.body)) })
  })

  router.post('/events/:id/add-seats', writeLimiter, async (req, res) => {
    const { seats } = parseInput(addSeatsSchema, req.body)
    res.json({ event: await eventService.addSeats(actorOf(res), req.params.id, seats) })
  })

  router.delete('/events/:id', writeLimiter, async (req, res) => {
    await eventService.remove(actorOf(res), req.params.id)
    res.status(204).end()
  })

  router.put('/events/:id/save', writeLimiter, async (req, res) => {
    await eventService.save(actorOf(res), req.params.id)
    res.status(204).end()
  })

  router.delete('/events/:id/save', writeLimiter, async (req, res) => {
    await eventService.unsave(actorOf(res), req.params.id)
    res.status(204).end()
  })

  router.get('/saved', async (_req, res) => {
    res.json({ events: await eventService.listSaved(actorOf(res)) })
  })

  router.get('/venues', async (req, res) => {
    res.json({ venues: await eventService.venues(parseInput(cityFilterSchema, req.query).city) })
  })

  router.get('/venues/nearby', async (req, res) => {
    const { limit, ...point } = parseInput(nearbySchema, req.query)
    res.json({ venues: await eventService.nearbyVenues(point, limit) })
  })

  router.get('/cities', async (_req, res) => {
    res.json({ cities: await eventService.cities() })
  })

  return router
}
