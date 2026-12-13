import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { inDays, venueIn } from '../support/eventFixtures'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

const EVENT_ID = '00000000-0000-4000-8000-000000000000'

/** Every events, venues and cities route, over HTTP, on PostgreSQL. */
describe('events API', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>
  let priya: string
  let ravi: string
  let mumbaiVenue: string

  const signUp = async (name: string, email: string) =>
    cookiePairFrom(await api.post('/api/auth/register').send({ name, email, password: 'Encore@123' }).expect(201))

  const newEvent = (overrides: Record<string, unknown> = {}) => ({
    name: 'Neon Tides Live',
    description: 'An electronic night by the sea.',
    category: 'concert',
    venueId: mumbaiVenue,
    startsAt: inDays(10).toISOString(),
    price: 1499,
    seats: 200,
    ...overrides,
  })

  const addEvent = async (cookie: string, overrides: Record<string, unknown> = {}) =>
    (await api.post('/api/events').set('Cookie', cookie).send(newEvent(overrides)).expect(201)).body.event

  beforeAll(async () => {
    db = await createTestDatabase()
  })
  beforeEach(async () => {
    await db.reset()
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', ADMIN_EMAILS: 'priya@example.com', TURNSTILE_SECRET_KEY: '' })
    api = request(buildApplication({ config, pool: db.pool, emails: new RecordingEmailSender() }))
    priya = await signUp('Priya Kumar', 'priya@example.com')
    ravi = await signUp('Ravi Shah', 'ravi@example.com')
    mumbaiVenue = await venueIn(db.pool, 'Mumbai')
  })
  afterAll(() => db.close())

  describe('needs a signed-in user', () => {
    it.each([
      ['get', '/api/events'],
      ['get', '/api/events/search?q=neon'],
      ['get', `/api/events/${EVENT_ID}`],
      ['post', '/api/events'],
      ['put', `/api/events/${EVENT_ID}`],
      ['delete', `/api/events/${EVENT_ID}`],
      ['post', `/api/events/${EVENT_ID}/add-seats`],
      ['get', '/api/venues'],
      ['get', '/api/venues/nearby?latitude=19&longitude=72.8'],
      ['get', '/api/cities'],
    ] as const)('%s %s answers 401 without a session', async (method, path) => {
      const res = await api[method](path).expect(401)
      expect(res.body.error.code).toBe('UNAUTHORIZED')
    })

    it('rejects a forged session cookie', async () => {
      await api.get('/api/events').set('Cookie', 'encore_session=not-a-real-token').expect(401)
    })
  })

  describe('adding an event', () => {
    it('lets an admin add one and marks it as theirs', async () => {
      const res = await api.post('/api/events').set('Cookie', priya).send(newEvent({ code: 'neon-live' })).expect(201)

      expect(res.body.event).toMatchObject({ code: 'NEON-LIVE', name: 'Neon Tides Live', isMine: true, seatsAvailable: 200, price: 1499 })
      const seenByRavi = await api.get(`/api/events/${res.body.event.id}`).set('Cookie', ravi).expect(200)
      expect(seenByRavi.body.event).toMatchObject({ id: res.body.event.id, isMine: false })
    })

    it('answers 403 to anyone who is not an admin, and adds nothing', async () => {
      const res = await api.post('/api/events').set('Cookie', ravi).send(newEvent()).expect(403)
      expect(res.body.error.code).toBe('FORBIDDEN')
      expect((await api.get('/api/events').set('Cookie', ravi).expect(200)).body.events).toEqual([])
    })

    it('tells the app whether the signed-in user is an admin', async () => {
      expect((await api.get('/api/auth/me').set('Cookie', priya).expect(200)).body.user.role).toBe('admin')
      expect((await api.get('/api/auth/me').set('Cookie', ravi).expect(200)).body.user.role).toBe('user')
    })

    it('ignores attempts to set who created it', async () => {
      const event = await addEvent(priya, { createdBy: EVENT_ID })
      expect(event.createdBy).not.toBe(EVENT_ID)
    })

    it('says which fields are wrong', async () => {
      const res = await api
        .post('/api/events')
        .set('Cookie', priya)
        .send(newEvent({ name: '', category: 'party', seats: 0, price: -5, venueId: 'nope', startsAt: 'tomorrow' }))
        .expect(400)
      expect(Object.keys(res.body.error.fields).sort()).toEqual(['category', 'name', 'price', 'seats', 'startsAt', 'venueId'])
    })

    it('refuses image links that are not https or our own pictures', async () => {
      const res = await api.post('/api/events').set('Cookie', priya).send(newEvent({ imageUrl: 'javascript:alert(1)' })).expect(400)
      expect(res.body.error.fields).toHaveProperty('imageUrl')
      await api.post('/api/events').set('Cookie', priya).send(newEvent({ code: 'PIC-1', imageUrl: 'https://cdn.example.com/a.jpg' })).expect(201)
    })

    it('answers 409 for a code already in use', async () => {
      await addEvent(priya, { code: 'NEON-LIVE' })
      const res = await api.post('/api/events').set('Cookie', priya).send(newEvent({ code: 'neon-live' })).expect(409)
      expect(res.body.error.code).toBe('EVENT_CODE_TAKEN')
    })
  })

  describe('browsing', () => {
    it('lists upcoming events, optionally by city', async () => {
      await addEvent(priya, { code: 'MUM-1' })
      await addEvent(priya, { code: 'DEL-1', name: 'Delhi Derby', venueId: await venueIn(db.pool, 'Delhi') })

      const all = await api.get('/api/events').set('Cookie', ravi).expect(200)
      expect(all.body.events.map((e: { code: string }) => e.code).sort()).toEqual(['DEL-1', 'MUM-1'])
      const delhi = await api.get('/api/events?city=delhi').set('Cookie', ravi).expect(200)
      expect(delhi.body.events.map((e: { code: string }) => e.code)).toEqual(['DEL-1'])
    })

    it('searches by name, category and price', async () => {
      await addEvent(priya, { code: 'JAZZ', name: 'Midnight Jazz', price: 800 })
      await addEvent(priya, { code: 'LAUGH', name: 'Late Laughs', category: 'comedy', price: 300 })

      const res = await api.get('/api/events/search?q=jazz&category=concert&maxPrice=900').set('Cookie', ravi).expect(200)
      expect(res.body.events.map((e: { code: string }) => e.code)).toEqual(['JAZZ'])
    })

    it('rejects bad search filters', async () => {
      const res = await api.get('/api/events/search?minPrice=cheap&category=party').set('Cookie', ravi).expect(400)
      expect(Object.keys(res.body.error.fields).sort()).toEqual(['category', 'minPrice'])
    })

    it('answers 404 for an unknown event', async () => {
      await api.get(`/api/events/${EVENT_ID}`).set('Cookie', ravi).expect(404)
      await api.get('/api/events/not-an-id').set('Cookie', ravi).expect(404)
    })
  })

  describe('changing an event', () => {
    it('lets an admin edit, add seats and delete', async () => {
      const event = await addEvent(priya)

      const edited = await api.put(`/api/events/${event.id}`).set('Cookie', priya).send({ name: 'Neon Tides: Encore', price: 1599 }).expect(200)
      expect(edited.body.event).toMatchObject({ name: 'Neon Tides: Encore', price: 1599 })
      const more = await api.post(`/api/events/${event.id}/add-seats`).set('Cookie', priya).send({ seats: 50 }).expect(200)
      expect(more.body.event).toMatchObject({ seatsTotal: 250, seatsAvailable: 250 })
      await api.delete(`/api/events/${event.id}`).set('Cookie', priya).expect(204)
      await api.get(`/api/events/${event.id}`).set('Cookie', priya).expect(404)
    })

    it('answers 403 to anyone who is not an admin', async () => {
      const event = await addEvent(priya)

      for (const call of [
        api.put(`/api/events/${event.id}`).set('Cookie', ravi).send({ name: 'Mine now' }),
        api.post(`/api/events/${event.id}/add-seats`).set('Cookie', ravi).send({ seats: 5 }),
        api.delete(`/api/events/${event.id}`).set('Cookie', ravi),
      ]) {
        const res = await call.expect(403)
        expect(res.body.error.code).toBe('FORBIDDEN')
      }
    })

    it('lets any admin change an event another admin added', async () => {
      const event = await addEvent(priya)
      await signUp('Ada Admin', 'admin@example.com')
      await db.pool.query(`UPDATE users SET role = 'admin' WHERE email = 'admin@example.com'`)
      const admin = cookiePairFrom(await api.post('/api/auth/login').send({ email: 'admin@example.com', password: 'Encore@123' }).expect(200))

      await api.post(`/api/events/${event.id}/add-seats`).set('Cookie', admin).send({ seats: 10 }).expect(200)
      await api.delete(`/api/events/${event.id}`).set('Cookie', admin).expect(204)
    })

    it('validates seat additions and edits', async () => {
      const event = await addEvent(priya)
      await api.post(`/api/events/${event.id}/add-seats`).set('Cookie', priya).send({ seats: -3 }).expect(400)
      await api.put(`/api/events/${event.id}`).set('Cookie', priya).send({ category: 'party' }).expect(400)
    })
  })

  describe('venues and cities', () => {
    it('lists only the cities with upcoming events, with their centres', async () => {
      await addEvent(priya)
      const res = await api.get('/api/cities').set('Cookie', ravi).expect(200)
      expect(res.body.cities).toEqual([{ name: 'Mumbai', latitude: expect.any(Number), longitude: expect.any(Number) }])
    })

    it('lists venues in a city', async () => {
      const res = await api.get('/api/venues?city=Pune').set('Cookie', ravi).expect(200)
      expect(res.body.venues.length).toBeGreaterThan(0)
      expect(res.body.venues.every((v: { city: string }) => v.city === 'Pune')).toBe(true)
    })

    it('finds the venues nearest a point, closest first', async () => {
      const res = await api.get('/api/venues/nearby?latitude=19.06&longitude=72.83&limit=3').set('Cookie', ravi).expect(200)
      expect(res.body.venues).toHaveLength(3)
      expect(res.body.venues[0].distanceKm).toBeLessThan(5)
    })

    it('rejects coordinates that are off the map', async () => {
      await api.get('/api/venues/nearby?latitude=200&longitude=72.8').set('Cookie', ravi).expect(400)
    })
  })
})
