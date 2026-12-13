import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { inDays, venueIn } from '../support/eventFixtures'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

const SOME_ID = '00000000-0000-4000-8000-000000000000'

describe('bookings API', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>
  let priya: string
  let ravi: string
  let eventId: string

  const signUp = async (name: string, email: string) =>
    cookiePairFrom(await api.post('/api/auth/register').send({ name, email, password: 'Encore@123' }).expect(201))

  beforeAll(async () => {
    db = await createTestDatabase()
  })
  beforeEach(async () => {
    await db.reset()
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', ADMIN_EMAILS: 'priya@example.com', TURNSTILE_SECRET_KEY: '' })
    api = request(buildApplication({ config, pool: db.pool, emails: new RecordingEmailSender() }))
    priya = await signUp('Priya Kumar', 'priya@example.com')
    ravi = await signUp('Ravi Shah', 'ravi@example.com')
    const created = await api
      .post('/api/events')
      .set('Cookie', priya)
      .send({ name: 'Neon Tides Live', category: 'concert', venueId: await venueIn(db.pool, 'Mumbai'), startsAt: inDays(5).toISOString(), price: 500, seats: 4 })
      .expect(201)
    eventId = created.body.event.id
  })
  afterAll(() => db.close())

  it.each([
    ['post', `/api/events/${SOME_ID}/book`],
    ['get', '/api/bookings/me'],
    ['post', `/api/bookings/${SOME_ID}/cancel`],
  ] as const)('%s %s answers 401 without a session', async (method, path) => {
    await api[method](path).expect(401)
  })

  it('books, lists and cancels', async () => {
    const booked = await api.post(`/api/events/${eventId}/book`).set('Cookie', ravi).send({ tickets: 2, promoCode: 'FLASH20' }).expect(201)
    expect(booked.body.booking).toMatchObject({ tickets: 2, totalPrice: 800, status: 'confirmed', event: { id: eventId } })

    const mine = await api.get('/api/bookings/me').set('Cookie', ravi).expect(200)
    expect(mine.body.bookings.map((b: { id: string }) => b.id)).toEqual([booked.body.booking.id])
    expect((await api.get('/api/bookings/me').set('Cookie', priya).expect(200)).body.bookings).toEqual([])

    const cancelled = await api.post(`/api/bookings/${booked.body.booking.id}/cancel`).set('Cookie', ravi).expect(200)
    expect(cancelled.body.booking.status).toBe('cancelled')
    const again = await api.post(`/api/bookings/${booked.body.booking.id}/cancel`).set('Cookie', ravi).expect(409)
    expect(again.body.error.code).toBe('ALREADY_CANCELLED')
  })

  it('answers 409 SOLD_OUT when there are not enough seats', async () => {
    const res = await api.post(`/api/events/${eventId}/book`).set('Cookie', ravi).send({ tickets: 5 }).expect(409)
    expect(res.body.error.code).toBe('SOLD_OUT')
  })

  it('checks the ticket count and promo code', async () => {
    for (const body of [{}, { tickets: 0 }, { tickets: 11 }, { tickets: 1.5 }, { tickets: '2' }]) {
      const res = await api.post(`/api/events/${eventId}/book`).set('Cookie', ravi).send(body).expect(400)
      expect(res.body.error.fields).toHaveProperty('tickets')
    }
    const res = await api.post(`/api/events/${eventId}/book`).set('Cookie', ravi).send({ tickets: 1, promoCode: 'NOPE' }).expect(400)
    expect(res.body.error.fields).toHaveProperty('promoCode')
  })

  it('answers 404 when cancelling someone else’s booking', async () => {
    const booked = await api.post(`/api/events/${eventId}/book`).set('Cookie', ravi).send({ tickets: 1 }).expect(201)
    await api.post(`/api/bookings/${booked.body.booking.id}/cancel`).set('Cookie', priya).expect(404)
  })

  it('answers 409 when deleting an event with confirmed bookings', async () => {
    await api.post(`/api/events/${eventId}/book`).set('Cookie', ravi).send({ tickets: 1 }).expect(201)
    const res = await api.delete(`/api/events/${eventId}`).set('Cookie', priya).expect(409)
    expect(res.body.error.code).toBe('EVENT_HAS_BOOKINGS')
  })
})
