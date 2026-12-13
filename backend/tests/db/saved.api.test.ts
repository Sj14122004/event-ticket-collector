import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { inDays, venueIn } from '../support/eventFixtures'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

const SOME_ID = '00000000-0000-4000-8000-000000000000'

describe('saved events API', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>
  let priya: string
  let ravi: string
  let venueId: string

  const signUp = async (name: string, email: string) =>
    cookiePairFrom(await api.post('/api/auth/register').send({ name, email, password: 'Encore@123' }).expect(201))
  const addEvent = async (name: string, days: number) =>
    (
      await api
        .post('/api/events')
        .set('Cookie', priya)
        .send({ name, category: 'concert', venueId, startsAt: inDays(days).toISOString(), price: 500, seats: 10 })
        .expect(201)
    ).body.event.id as string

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
    ['put', `/api/events/${SOME_ID}/save`],
    ['delete', `/api/events/${SOME_ID}/save`],
    ['get', '/api/saved'],
  ] as const)('%s %s answers 401 without a session', async (method, path) => {
    await api[method](path).expect(401)
  })

  it('saves events, lists them soonest first, and shows them as saved', async () => {
    const later = await addEvent('Later Show', 9)
    const sooner = await addEvent('Sooner Show', 2)

    await api.put(`/api/events/${later}/save`).set('Cookie', ravi).expect(204)
    await api.put(`/api/events/${sooner}/save`).set('Cookie', ravi).expect(204)

    const saved = await api.get('/api/saved').set('Cookie', ravi).expect(200)
    expect(saved.body.events.map((e: { id: string; saved: boolean }) => [e.id, e.saved])).toEqual([
      [sooner, true],
      [later, true],
    ])
    expect((await api.get(`/api/events/${later}`).set('Cookie', ravi)).body.event.saved).toBe(true)
  })

  it('keeps each person’s saved list to themselves', async () => {
    const id = await addEvent('Show', 3)
    await api.put(`/api/events/${id}/save`).set('Cookie', ravi).expect(204)

    expect((await api.get('/api/saved').set('Cookie', priya)).body.events).toEqual([])
    expect((await api.get(`/api/events/${id}`).set('Cookie', priya)).body.event.saved).toBe(false)
  })

  it('saving twice is harmless, and unsaving removes it', async () => {
    const id = await addEvent('Show', 3)
    await api.put(`/api/events/${id}/save`).set('Cookie', ravi).expect(204)
    await api.put(`/api/events/${id}/save`).set('Cookie', ravi).expect(204)
    await api.delete(`/api/events/${id}/save`).set('Cookie', ravi).expect(204)
    await api.delete(`/api/events/${id}/save`).set('Cookie', ravi).expect(204)

    expect((await api.get('/api/saved').set('Cookie', ravi)).body.events).toEqual([])
  })

  it('answers 404 when saving an event that does not exist', async () => {
    await api.put(`/api/events/${SOME_ID}/save`).set('Cookie', ravi).expect(404)
    await api.put('/api/events/not-an-id/save').set('Cookie', ravi).expect(404)
  })
})
