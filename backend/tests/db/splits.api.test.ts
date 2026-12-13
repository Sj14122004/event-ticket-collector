import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { inDays, venueIn } from '../support/eventFixtures'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

const SOME_ID = '00000000-0000-4000-8000-000000000000'

/** Squad bill splits: post "I want to split N tickets for this event", and others join. */
describe('bill splits API', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>
  let priya: string
  let ravi: string
  let meera: string
  let eventId: string

  const signUp = async (name: string, email: string) =>
    cookiePairFrom(await api.post('/api/auth/register').send({ name, email, password: 'Encore@123' }).expect(201))
  const startSplit = async (cookie: string, body: Record<string, unknown> = {}) =>
    (await api.post('/api/splits').set('Cookie', cookie).send({ eventId, seats: 3, note: 'Front row, anyone?', ...body }).expect(201)).body.split

  beforeAll(async () => {
    db = await createTestDatabase()
  })
  beforeEach(async () => {
    await db.reset()
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', ADMIN_EMAILS: 'priya@example.com', TURNSTILE_SECRET_KEY: '' })
    api = request(buildApplication({ config, pool: db.pool, emails: new RecordingEmailSender() }))
    priya = await signUp('Priya Kumar', 'priya@example.com')
    ravi = await signUp('Ravi Shah', 'ravi@example.com')
    meera = await signUp('Meera Iyer', 'meera@example.com')
    const created = await api
      .post('/api/events')
      .set('Cookie', priya)
      .send({ name: 'Neon Tides Live', category: 'concert', venueId: await venueIn(db.pool, 'Mumbai'), startsAt: inDays(5).toISOString(), price: 1200, seats: 50 })
      .expect(201)
    eventId = created.body.event.id
  })
  afterAll(() => db.close())

  it.each([
    ['get', '/api/splits'],
    ['get', '/api/splits/mine'],
    ['post', '/api/splits'],
    ['post', `/api/splits/${SOME_ID}/join`],
    ['post', `/api/splits/${SOME_ID}/leave`],
    ['delete', `/api/splits/${SOME_ID}`],
  ] as const)('%s %s answers 401 without a session', async (method, path) => {
    await api[method](path).expect(401)
  })

  it('posts a split request with the host as its first member and works out each share', async () => {
    const split = await startSplit(ravi)

    expect(split).toMatchObject({
      seats: 3,
      note: 'Front row, anyone?',
      host: { firstName: 'Ravi' },
      members: [{ firstName: 'Ravi' }],
      seatsLeft: 2,
      full: false,
      totalPrice: 3600,
      shareEach: 1200,
      isMine: true,
      joined: true,
      event: { id: eventId, name: 'Neon Tides Live' },
    })
  })

  it('never shows members’ emails', async () => {
    await startSplit(ravi)
    const res = await api.get('/api/splits').set('Cookie', meera).expect(200)
    expect(JSON.stringify(res.body)).not.toMatch(/@example\.com/)
  })

  it('lists events with their open splits, for everyone to see', async () => {
    const split = await startSplit(ravi)

    const res = await api.get('/api/splits').set('Cookie', meera).expect(200)

    expect(res.body.events).toHaveLength(1)
    expect(res.body.events[0].event).toMatchObject({ id: eventId, name: 'Neon Tides Live', venue: { city: 'Mumbai' } })
    expect(res.body.events[0].splits).toEqual([expect.objectContaining({ id: split.id, isMine: false, joined: false, seatsLeft: 2 })])
  })

  it('lets others join until it is full, then stops listing it as open', async () => {
    const split = await startSplit(ravi, { seats: 2 })

    const joined = await api.post(`/api/splits/${split.id}/join`).set('Cookie', meera).expect(200)
    expect(joined.body.split).toMatchObject({ full: true, seatsLeft: 0, joined: true, members: [{ firstName: 'Ravi' }, { firstName: 'Meera' }] })

    const full = await api.post(`/api/splits/${split.id}/join`).set('Cookie', priya).expect(409)
    expect(full.body.error.code).toBe('SPLIT_FULL')
    expect((await api.get('/api/splits').set('Cookie', priya)).body.events).toEqual([])
  })

  it('joining twice is harmless', async () => {
    const split = await startSplit(ravi)
    await api.post(`/api/splits/${split.id}/join`).set('Cookie', meera).expect(200)
    const again = await api.post(`/api/splits/${split.id}/join`).set('Cookie', meera).expect(200)
    expect(again.body.split.members).toHaveLength(2)
  })

  it('never lets more people in than seats, even when everyone joins at once', async () => {
    const split = await startSplit(ravi, { seats: 2 })
    const others = await Promise.all(['a', 'b', 'c', 'd'].map((n) => signUp(`Person ${n}`, `${n}@example.com`)))

    const results = await Promise.all(others.map((cookie) => api.post(`/api/splits/${split.id}/join`).set('Cookie', cookie)))

    expect(results.filter((r) => r.status === 200)).toHaveLength(1)
    expect(results.filter((r) => r.status === 409)).toHaveLength(3)
  })

  it('lets a member leave, but not the host', async () => {
    const split = await startSplit(ravi)
    await api.post(`/api/splits/${split.id}/join`).set('Cookie', meera).expect(200)

    const left = await api.post(`/api/splits/${split.id}/leave`).set('Cookie', meera).expect(200)
    expect(left.body.split).toMatchObject({ joined: false, seatsLeft: 2 })
    const host = await api.post(`/api/splits/${split.id}/leave`).set('Cookie', ravi).expect(409)
    expect(host.body.error.code).toBe('HOST_CANNOT_LEAVE')
  })

  it('lets only the host close it', async () => {
    const split = await startSplit(ravi)
    expect((await api.delete(`/api/splits/${split.id}`).set('Cookie', meera).expect(403)).body.error.code).toBe('FORBIDDEN')
    await api.delete(`/api/splits/${split.id}`).set('Cookie', ravi).expect(204)
    expect((await api.get('/api/splits').set('Cookie', meera)).body.events).toEqual([])
    await api.post(`/api/splits/${split.id}/join`).set('Cookie', meera).expect(404)
  })

  it('lists the splits I host or joined, full ones included', async () => {
    const mine = await startSplit(ravi, { seats: 2 })
    const theirs = await startSplit(priya)
    await api.post(`/api/splits/${theirs.id}/join`).set('Cookie', ravi).expect(200)
    await api.post(`/api/splits/${mine.id}/join`).set('Cookie', meera).expect(200)

    const res = await api.get('/api/splits/mine').set('Cookie', ravi).expect(200)
    expect(res.body.splits.map((s: { id: string }) => s.id).sort()).toEqual([mine.id, theirs.id].sort())
    expect((await api.get('/api/splits/mine').set('Cookie', meera)).body.splits.map((s: { id: string }) => s.id)).toEqual([mine.id])
  })

  it('refuses a second open split by the same host for the same event', async () => {
    await startSplit(ravi)
    const res = await api.post('/api/splits').set('Cookie', ravi).send({ eventId, seats: 4 }).expect(409)
    expect(res.body.error.code).toBe('SPLIT_EXISTS')
  })

  it('checks the input', async () => {
    const res = await api.post('/api/splits').set('Cookie', ravi).send({ eventId: 'x', seats: 1, note: 'n'.repeat(201) }).expect(400)
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['eventId', 'note', 'seats'])
    await api.post('/api/splits').set('Cookie', ravi).send({ eventId: SOME_ID, seats: 2 }).expect(404)
  })

  it('refuses splits for, and joining splits of, events that have started', async () => {
    const split = await startSplit(ravi)
    await db.pool.query(`UPDATE events SET starts_at = now() - interval '1 minute' WHERE id = $1`, [eventId])

    expect((await api.post(`/api/splits/${split.id}/join`).set('Cookie', meera).expect(409)).body.error.code).toBe('EVENT_STARTED')
    expect((await api.post('/api/splits').set('Cookie', meera).send({ eventId, seats: 2 }).expect(409)).body.error.code).toBe('EVENT_STARTED')
    expect((await api.get('/api/splits').set('Cookie', meera)).body.events).toEqual([])
  })
})
