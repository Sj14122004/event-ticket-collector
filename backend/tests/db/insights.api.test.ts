import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { inDays, venueIn } from '../support/eventFixtures'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

/** Rewards, perks and analytics: all worked out from the user's own bookings. */
describe('rewards, perks and analytics API', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>
  let priya: string
  let ravi: string
  let venueId: string

  const signUp = async (name: string, email: string) =>
    cookiePairFrom(await api.post('/api/auth/register').send({ name, email, password: 'Encore@123' }).expect(201))
  const addEvent = async (overrides: Record<string, unknown> = {}) =>
    (
      await api
        .post('/api/events')
        .set('Cookie', priya)
        .send({ name: 'Neon Tides Live', category: 'concert', venueId, startsAt: inDays(5).toISOString(), price: 2500, seats: 50, ...overrides })
        .expect(201)
    ).body.event.id as string
  const book = async (cookie: string, eventId: string, tickets: number, promoCode?: string) =>
    (await api.post(`/api/events/${eventId}/book`).set('Cookie', cookie).send({ tickets, promoCode }).expect(201)).body.booking

  beforeAll(async () => {
    db = await createTestDatabase()
  })
  beforeEach(async () => {
    await db.reset()
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', ADMIN_EMAILS: 'priya@example.com', TURNSTILE_SECRET_KEY: '' })
    api = request(buildApplication({ config, pool: db.pool, emails: new RecordingEmailSender() }))
    priya = await signUp('Priya Kumar', 'priya@example.com')
    ravi = await signUp('Ravi Shah', 'ravi@example.com')
    venueId = await venueIn(db.pool, 'Mumbai')
  })
  afterAll(() => db.close())

  it.each([
    ['get', '/api/rewards'],
    ['get', '/api/perks'],
    ['post', '/api/perks/draw/enter'],
    ['post', '/api/perks/raffle/enter'],
    ['get', '/api/analytics'],
  ] as const)('%s %s answers 401 without a session', async (method, path) => {
    await api[method](path).expect(401)
  })

  describe('rewards', () => {
    it('starts at Bronze with no points', async () => {
      const res = await api.get('/api/rewards').set('Cookie', ravi).expect(200)
      expect(res.body.rewards).toMatchObject({ points: 0, tier: 'Bronze', nextTier: { name: 'Silver', at: 500, pointsToGo: 500 } })
    })

    it('earns a point per ₹10 on confirmed bookings and climbs tiers', async () => {
      await book(ravi, await addEvent(), 2)

      const res = await api.get('/api/rewards').set('Cookie', ravi).expect(200)
      expect(res.body.rewards).toMatchObject({ points: 500, tier: 'Silver', nextTier: { name: 'Gold', at: 2000, pointsToGo: 1500 } })
      expect((await api.get('/api/rewards').set('Cookie', priya)).body.rewards.points).toBe(0)
    })

    it('takes the points back when a booking is cancelled', async () => {
      const booking = await book(ravi, await addEvent(), 2)
      await api.post(`/api/bookings/${booking.id}/cancel`).set('Cookie', ravi).expect(200)
      expect((await api.get('/api/rewards').set('Cookie', ravi)).body.rewards.points).toBe(0)
    })

    it('has no next tier at Platinum', async () => {
      await book(ravi, await addEvent({ price: 10000 }), 5)
      const res = await api.get('/api/rewards').set('Cookie', ravi).expect(200)
      expect(res.body.rewards).toMatchObject({ points: 5000, tier: 'Platinum', nextTier: null })
    })
  })

  describe('perks', () => {
    it('shows the weekly draw closing on a Sunday evening, the raffle, and the FLASH20 offer', async () => {
      const res = await api.get('/api/perks').set('Cookie', ravi).expect(200)
      const closesAt = new Date(res.body.perks.draw.closesAt)

      expect(closesAt.getUTCDay()).toBe(0)
      expect(closesAt.getTime()).toBeGreaterThan(Date.now())
      expect(res.body.perks).toMatchObject({
        draw: { entered: false, entries: 0 },
        raffle: { entered: false },
        offer: { code: 'FLASH20', percentOff: 20 },
      })
    })

    it('enters the draw once with a free entry, and adds 5 entries per ticket booked this week', async () => {
      await api.post('/api/perks/draw/enter').set('Cookie', ravi).expect(200)
      await api.post('/api/perks/draw/enter').set('Cookie', ravi).expect(200)
      await book(ravi, await addEvent(), 2)

      const res = await api.get('/api/perks').set('Cookie', ravi).expect(200)
      expect(res.body.perks.draw).toMatchObject({ entered: true, entries: 11 })
      expect((await api.get('/api/perks').set('Cookie', priya)).body.perks.draw).toMatchObject({ entered: false, entries: 0 })
    })

    it('enters the raffle', async () => {
      const res = await api.post('/api/perks/raffle/enter').set('Cookie', ravi).expect(200)
      expect(res.body.perks.raffle.entered).toBe(true)
    })

    it('answers 404 for a contest that does not exist', async () => {
      await api.post('/api/perks/lottery/enter').set('Cookie', ravi).expect(404)
    })
  })

  describe('analytics', () => {
    it('is all zero before any booking', async () => {
      const res = await api.get('/api/analytics').set('Cookie', ravi).expect(200)
      expect(res.body.analytics).toEqual({
        totals: { bookings: 0, tickets: 0, spent: 0, saved: 0, upcoming: 0, attended: 0 },
        byMonth: [],
        byCategory: [],
      })
    })

    it('adds up my confirmed bookings by month and category', async () => {
      await book(ravi, await addEvent({ price: 1000 }), 2, 'FLASH20')
      await book(ravi, await addEvent({ name: 'Late Laughs', category: 'comedy', price: 300 }), 1)
      const cancelled = await book(ravi, await addEvent({ name: 'Cancelled Show', price: 999 }), 1)
      await api.post(`/api/bookings/${cancelled.id}/cancel`).set('Cookie', ravi).expect(200)
      await book(priya, await addEvent({ name: 'Priya’s Show' }), 3)

      const { analytics } = (await api.get('/api/analytics').set('Cookie', ravi).expect(200)).body

      expect(analytics.totals).toEqual({ bookings: 2, tickets: 3, spent: 1900, saved: 400, upcoming: 2, attended: 0 })
      const month = new Date().toISOString().slice(0, 7)
      expect(analytics.byMonth).toEqual([{ month, tickets: 3, spent: 1900 }])
      expect(analytics.byCategory).toEqual([
        { category: 'concert', tickets: 2, spent: 1600 },
        { category: 'comedy', tickets: 1, spent: 300 },
      ])
    })
  })
})
