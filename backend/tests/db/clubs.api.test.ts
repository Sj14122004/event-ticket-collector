import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { inDays } from '../support/eventFixtures'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

interface ClubBody {
  id: string
  name: string
  area: string
  city: string
  music: string
  hours: string
  imageUrl: string
  nights: { id: string; name: string; category: string }[]
}

/** Dance clubs: seeded in every city, each with its upcoming club nights, booked like any event. */
describe('clubs API', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>
  let ravi: string

  const clubsIn = async (city?: string): Promise<ClubBody[]> =>
    (await api.get(`/api/clubs${city ? `?city=${city}` : ''}`).set('Cookie', ravi).expect(200)).body.clubs

  const addNight = async (venueId: string, overrides: Record<string, unknown> = {}) =>
    (
      await api
        .post('/api/events')
        .set('Cookie', ravi)
        .send({ name: 'Techno Friday', category: 'nightlife', venueId, startsAt: inDays(5).toISOString(), price: 999, seats: 300, ...overrides })
        .expect(201)
    ).body.event

  beforeAll(async () => {
    db = await createTestDatabase()
  })
  beforeEach(async () => {
    await db.reset()
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', ADMIN_EMAILS: 'ravi@example.com', TURNSTILE_SECRET_KEY: '' })
    api = request(buildApplication({ config, pool: db.pool, emails: new RecordingEmailSender() }))
    ravi = cookiePairFrom(await api.post('/api/auth/register').send({ name: 'Ravi Shah', email: 'ravi@example.com', password: 'Encore@123' }).expect(201))
  })
  afterAll(() => db.close())

  it('needs a signed-in user', async () => {
    await api.get('/api/clubs').expect(401)
  })

  it('has dance clubs in every city', async () => {
    const cities = new Set((await clubsIn()).map((club) => club.city))
    expect([...cities].sort()).toEqual(['Bengaluru', 'Delhi', 'Mumbai', 'Pune'])
  })

  it('lists the clubs in a city with a picture, music and opening hours', async () => {
    const clubs = await clubsIn('mumbai')

    expect(clubs.length).toBeGreaterThan(0)
    for (const club of clubs) {
      expect(club).toMatchObject({ city: 'Mumbai', name: expect.any(String), area: expect.any(String), music: expect.any(String), hours: expect.any(String) })
      expect(club.imageUrl).toMatch(/^\/images\/clubs\/[\w-]+\.webp$/)
    }
  })

  it('shows each club’s upcoming nights, soonest first, and not past ones', async () => {
    const [club] = await clubsIn('Mumbai')
    const later = await addNight(club.id, { name: 'House Saturday', startsAt: inDays(9).toISOString() })
    const sooner = await addNight(club.id)
    await db.pool.query(
      `INSERT INTO events (code, name, category, venue_id, starts_at, price, seats_total, seats_available)
       VALUES ('LAST-WEEK', 'Last Week', 'nightlife', $1, now() - interval '7 days', 500, 10, 10)`,
      [club.id],
    )

    const listed = (await clubsIn('Mumbai')).find((c) => c.id === club.id)!

    expect(listed.nights.map((night) => night.id)).toEqual([sooner.id, later.id])
    expect(listed.nights[0]).toMatchObject({ name: 'Techno Friday', category: 'nightlife' })
  })

  it('books a club night the same way as any event', async () => {
    const [club] = await clubsIn('Pune')
    const night = await addNight(club.id)

    const res = await api.post(`/api/events/${night.id}/book`).set('Cookie', ravi).send({ tickets: 2 }).expect(201)

    expect(res.body.booking).toMatchObject({ tickets: 2, status: 'confirmed' })
  })
})
