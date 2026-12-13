import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { DAY, inDays, venueIn } from '../support/eventFixtures'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

const SOME_ID = '00000000-0000-4000-8000-000000000000'

interface Note {
  id: string
  kind: string
  title: string
  body: string
  link: string | null
  read: boolean
}

/** The bell in the navbar. */
describe('notifications API', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>
  let priya: string
  let ravi: string
  let meera: string
  let venueId: string

  const signUp = async (name: string, email: string) =>
    cookiePairFrom(await api.post('/api/auth/register').send({ name, email, password: 'Encore@123' }).expect(201))
  const addEvent = async (startsAt = inDays(5)) =>
    (
      await api
        .post('/api/events')
        .set('Cookie', priya)
        .send({ name: 'Neon Tides Live', category: 'concert', venueId, startsAt: startsAt.toISOString(), price: 500, seats: 20 })
        .expect(201)
    ).body.event.id as string
  const bell = async (cookie: string) => (await api.get('/api/notifications').set('Cookie', cookie).expect(200)).body as { notifications: Note[]; unreadCount: number }
  const kinds = async (cookie: string) => (await bell(cookie)).notifications.map((n) => n.kind)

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
    venueId = await venueIn(db.pool, 'Mumbai')
  })
  afterAll(() => db.close())

  it.each([
    ['get', '/api/notifications'],
    ['post', `/api/notifications/${SOME_ID}/read`],
    ['post', '/api/notifications/read-all'],
  ] as const)('%s %s answers 401 without a session', async (method, path) => {
    await api[method](path).expect(401)
  })

  it('starts empty', async () => {
    expect(await bell(ravi)).toEqual({ notifications: [], unreadCount: 0 })
  })

  it('tells me when a booking is confirmed and when it is cancelled, newest first', async () => {
    const booking = (await api.post(`/api/events/${await addEvent()}/book`).set('Cookie', ravi).send({ tickets: 2 }).expect(201)).body.booking
    await api.post(`/api/bookings/${booking.id}/cancel`).set('Cookie', ravi).expect(200)

    const { notifications, unreadCount } = await bell(ravi)
    expect(unreadCount).toBe(2)
    expect(notifications).toEqual([
      expect.objectContaining({ kind: 'booking_cancelled', read: false, link: '/dashboard/tickets' }),
      expect.objectContaining({ kind: 'booking_confirmed', read: false, title: expect.stringContaining('Neon Tides Live') }),
    ])
    expect(await kinds(priya)).toEqual([])
  })

  it('marks one as read, or all of them', async () => {
    const eventId = await addEvent()
    await api.post(`/api/events/${eventId}/book`).set('Cookie', ravi).send({ tickets: 1 }).expect(201)
    await api.post(`/api/events/${eventId}/book`).set('Cookie', ravi).send({ tickets: 1 }).expect(201)
    const [first] = (await bell(ravi)).notifications

    await api.post(`/api/notifications/${first.id}/read`).set('Cookie', ravi).expect(204)
    expect((await bell(ravi)).unreadCount).toBe(1)
    await api.post('/api/notifications/read-all').set('Cookie', ravi).expect(204)
    const after = await bell(ravi)
    expect(after.unreadCount).toBe(0)
    expect(after.notifications.every((n) => n.read)).toBe(true)
  })

  it('will not mark someone else’s notification', async () => {
    await api.post(`/api/events/${await addEvent()}/book`).set('Cookie', ravi).send({ tickets: 1 }).expect(201)
    const [note] = (await bell(ravi)).notifications

    await api.post(`/api/notifications/${note.id}/read`).set('Cookie', priya).expect(404)
    await api.post('/api/notifications/read-all').set('Cookie', priya).expect(204)
    expect((await bell(ravi)).unreadCount).toBe(1)
  })

  it('reminds me once about a booked event starting within a day', async () => {
    const soon = await addEvent(new Date(Date.now() + 3 * 60 * 60 * 1000))
    const later = await addEvent(new Date(Date.now() + 3 * DAY))
    await api.post(`/api/events/${soon}/book`).set('Cookie', ravi).send({ tickets: 1 }).expect(201)
    await api.post(`/api/events/${later}/book`).set('Cookie', ravi).send({ tickets: 1 }).expect(201)

    await bell(ravi)
    expect((await kinds(ravi)).filter((kind) => kind === 'event_reminder')).toHaveLength(1)
  })

  it('tells a split’s host when someone joins, and everyone when it fills', async () => {
    const eventId = await addEvent()
    const split = (await api.post('/api/splits').set('Cookie', ravi).send({ eventId, seats: 3 }).expect(201)).body.split

    await api.post(`/api/splits/${split.id}/join`).set('Cookie', meera).expect(200)
    expect(await kinds(ravi)).toEqual(['split_joined'])
    expect((await bell(ravi)).notifications[0].body).toContain('Meera')

    await api.post(`/api/splits/${split.id}/join`).set('Cookie', priya).expect(200)
    expect(await kinds(ravi)).toEqual(['split_full', 'split_joined', 'split_joined'])
    expect(await kinds(meera)).toEqual(['split_full'])
    expect(await kinds(priya)).toEqual(['split_full'])
  })

  it('warns me when my password changes', async () => {
    await api.post('/api/me/password').set('Cookie', ravi).send({ currentPassword: 'Encore@123', newPassword: 'Brand-new-1' }).expect(204)
    expect((await bell(ravi)).notifications).toEqual([expect.objectContaining({ kind: 'security', title: 'Your password was changed' })])
  })
})
