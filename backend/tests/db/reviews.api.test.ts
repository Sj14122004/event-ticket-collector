import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { inDays } from '../support/eventFixtures'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

interface ReviewsBody {
  average: number | null
  count: number
  reviews: { id: string; author: string; rating: number; comment: string; createdAt: string; mine: boolean }[]
}

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'

/** Star ratings (1 to 5) with an optional comment, on events and on clubs. One review per person, which they can change. */
describe('reviews API', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>
  let ravi: string
  let priya: string
  let eventId: string
  let clubId: string

  const reviewsOf = async (path: string, cookie = priya): Promise<ReviewsBody> => (await api.get(`/api/${path}/reviews`).set('Cookie', cookie).expect(200)).body
  const rate = (path: string, body: Record<string, unknown>, cookie = priya) => api.put(`/api/${path}/reviews`).set('Cookie', cookie).send(body)
  const signUp = async (name: string, email: string) =>
    cookiePairFrom(await api.post('/api/auth/register').send({ name, email, password: 'Encore@123' }).expect(201))

  beforeAll(async () => {
    db = await createTestDatabase()
  })
  beforeEach(async () => {
    await db.reset()
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', ADMIN_EMAILS: 'ravi@example.com', TURNSTILE_SECRET_KEY: '' })
    api = request(buildApplication({ config, pool: db.pool, emails: new RecordingEmailSender() }))
    ravi = await signUp('Ravi Shah', 'ravi@example.com')
    priya = await signUp('Priya Nair', 'priya@example.com')
    const [club] = (await api.get('/api/clubs?city=Mumbai').set('Cookie', ravi).expect(200)).body.clubs
    clubId = club.id
    eventId = (
      await api
        .post('/api/events')
        .set('Cookie', ravi)
        .send({ name: 'Jazz by the Bay', category: 'concert', venueId: clubId, startsAt: inDays(5).toISOString(), price: 999, seats: 100 })
        .expect(201)
    ).body.event.id
  })
  afterAll(() => db.close())

  describe.each([
    ['events', () => `events/${eventId}`],
    ['clubs', () => `clubs/${clubId}`],
  ])('on %s', (_kind, target) => {
    it('needs a signed-in user', async () => {
      await api.get(`/api/${target()}/reviews`).expect(401)
      await api.put(`/api/${target()}/reviews`).send({ rating: 5 }).expect(401)
    })

    it('starts with no reviews and no average', async () => {
      expect(await reviewsOf(target())).toEqual({ average: null, count: 0, reviews: [] })
    })

    it('adds a star rating with a comment, shown with the reviewer’s name', async () => {
      const res = await rate(target(), { rating: 4, comment: '  Great sound, long queue.  ' }).expect(200)

      expect(res.body.review).toMatchObject({ author: 'Priya Nair', rating: 4, comment: 'Great sound, long queue.', mine: true })
      const listed = await reviewsOf(target())
      expect(listed).toMatchObject({ average: 4, count: 1 })
      expect(listed.reviews).toEqual([expect.objectContaining({ author: 'Priya Nair', rating: 4, comment: 'Great sound, long queue.', mine: true })])
      expect(new Date(listed.reviews[0].createdAt).getTime()).not.toBeNaN()
    })

    it('allows a rating without a comment', async () => {
      const res = await rate(target(), { rating: 5 }).expect(200)

      expect(res.body.review).toMatchObject({ rating: 5, comment: '' })
    })

    it('keeps one review per person: rating again replaces it', async () => {
      await rate(target(), { rating: 2, comment: 'Meh' }).expect(200)
      await rate(target(), { rating: 5, comment: 'Changed my mind' }).expect(200)

      const listed = await reviewsOf(target())
      expect(listed.count).toBe(1)
      expect(listed.reviews[0]).toMatchObject({ rating: 5, comment: 'Changed my mind' })
    })

    it('averages everyone’s ratings to one decimal and lists the newest first', async () => {
      await rate(target(), { rating: 5, comment: 'First' }).expect(200)
      await rate(target(), { rating: 4, comment: 'Second' }, ravi).expect(200)
      const meera = await signUp('Meera Iyer', 'meera@example.com')
      await rate(target(), { rating: 4, comment: 'Third' }, meera).expect(200)

      const listed = await reviewsOf(target())

      expect(listed).toMatchObject({ average: 4.3, count: 3 })
      expect(listed.reviews.map((review) => review.comment)).toEqual(['Third', 'Second', 'First'])
      expect(listed.reviews.map((review) => review.mine)).toEqual([false, false, true])
    })

    it.each([[0], [6], [3.5], ['five'], [undefined]])('rejects a rating of %p', async (rating) => {
      const res = await rate(target(), { rating }).expect(400)

      expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', fields: { rating: expect.any(String) } })
    })

    it('rejects a comment over 1000 characters', async () => {
      const res = await rate(target(), { rating: 3, comment: 'a'.repeat(1001) }).expect(400)

      expect(res.body.error.fields).toHaveProperty('comment')
    })
  })

  it('keeps event and club reviews apart', async () => {
    await rate(`events/${eventId}`, { rating: 1 }).expect(200)

    expect((await reviewsOf(`clubs/${clubId}`)).count).toBe(0)
  })

  it.each([['events'], ['clubs']])('answers 404 for %s that don’t exist', async (kind) => {
    await api.get(`/api/${kind}/${UNKNOWN_ID}/reviews`).set('Cookie', priya).expect(404)
    await rate(`${kind}/${UNKNOWN_ID}`, { rating: 3 }).expect(404)
  })

  it('removes an event’s reviews when the event is deleted', async () => {
    await rate(`events/${eventId}`, { rating: 3 }).expect(200)
    await api.delete(`/api/events/${eventId}`).set('Cookie', ravi).expect(204)

    const { rows } = await db.pool.query('SELECT count(*)::int AS n FROM reviews')
    expect(rows[0].n).toBe(0)
  })
})
