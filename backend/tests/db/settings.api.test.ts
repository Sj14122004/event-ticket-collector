import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { inDays, venueIn } from '../support/eventFixtures'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

/** Settings: profile, location, appearance and password. */
describe('settings API', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>
  let ravi: string

  beforeAll(async () => {
    db = await createTestDatabase()
  })
  beforeEach(async () => {
    await db.reset()
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', ADMIN_EMAILS: 'meera@example.com', TURNSTILE_SECRET_KEY: '' })
    api = request(buildApplication({ config, pool: db.pool, emails: new RecordingEmailSender() }))
    ravi = cookiePairFrom(await api.post('/api/auth/register').send({ name: 'Ravi Shah', email: 'ravi@example.com', password: 'Encore@123' }).expect(201))
  })
  afterAll(() => db.close())

  it.each([
    ['get', '/api/me/settings'],
    ['patch', '/api/me/profile'],
    ['put', '/api/me/location'],
    ['put', '/api/me/appearance'],
    ['post', '/api/me/password'],
  ] as const)('%s %s answers 401 without a session', async (method, path) => {
    await api[method](path).expect(401)
  })

  it('starts with no city, the dark theme and a password', async () => {
    const res = await api.get('/api/me/settings').set('Cookie', ravi).expect(200)
    expect(res.body.settings).toEqual({ name: 'Ravi Shah', email: 'ravi@example.com', city: null, theme: 'dark', hasPassword: true })
  })

  describe('profile', () => {
    it('changes my name, which /me then shows', async () => {
      const res = await api.patch('/api/me/profile').set('Cookie', ravi).send({ name: '  Ravi S. Shah ' }).expect(200)
      expect(res.body.settings.name).toBe('Ravi S. Shah')
      expect((await api.get('/api/auth/me').set('Cookie', ravi)).body.user.name).toBe('Ravi S. Shah')
    })

    it('refuses a blank name and ignores attempts to change email or role', async () => {
      await api.patch('/api/me/profile').set('Cookie', ravi).send({ name: ' ' }).expect(400)
      await api.patch('/api/me/profile').set('Cookie', ravi).send({ name: 'Ravi', email: 'x@example.com', role: 'admin' }).expect(200)
      expect((await api.get('/api/auth/me').set('Cookie', ravi)).body.user).toMatchObject({ email: 'ravi@example.com', role: 'user' })
    })
  })

  describe('location', () => {
    it('picks a city from the list', async () => {
      const res = await api.put('/api/me/location').set('Cookie', ravi).send({ city: 'pune' }).expect(200)
      expect(res.body.settings.city).toBe('Pune')
    })

    it('refuses a city we have no venues in', async () => {
      const res = await api.put('/api/me/location').set('Cookie', ravi).send({ city: 'Atlantis' }).expect(400)
      expect(res.body.error.fields).toHaveProperty('city')
    })

    it('finds the nearest city from my browser’s coordinates', async () => {
      const res = await api.put('/api/me/location').set('Cookie', ravi).send({ latitude: 28.61, longitude: 77.21 }).expect(200)
      expect(res.body.settings.city).toBe('Delhi')
    })

    it('from my coordinates picks the nearest city that has an upcoming event', async () => {
      const mumbaiVenue = await venueIn(db.pool, 'Mumbai')
      const meera = cookiePairFrom(await api.post('/api/auth/register').send({ name: 'Meera Iyer', email: 'meera@example.com', password: 'Encore@123' }).expect(201))
      await api.post('/api/events').set('Cookie', meera).send({
        name: 'Neon Tides Live', category: 'concert', venueId: mumbaiVenue, startsAt: inDays(10).toISOString(), price: 1499, seats: 200,
      }).expect(201)

      const res = await api.put('/api/me/location').set('Cookie', ravi).send({ latitude: 28.61, longitude: 77.21 }).expect(200)

      expect(res.body.settings.city).toBe('Mumbai')
    })

    it('refuses coordinates off the map, or neither a city nor coordinates', async () => {
      await api.put('/api/me/location').set('Cookie', ravi).send({ latitude: 95, longitude: 77 }).expect(400)
      await api.put('/api/me/location').set('Cookie', ravi).send({}).expect(400)
    })
  })

  describe('appearance', () => {
    it('saves dark, light or system', async () => {
      for (const theme of ['dark', 'light', 'system']) {
        const res = await api.put('/api/me/appearance').set('Cookie', ravi).send({ theme }).expect(200)
        expect(res.body.settings.theme).toBe(theme)
      }
      await api.put('/api/me/appearance').set('Cookie', ravi).send({ theme: 'neon' }).expect(400)
    })
  })

  describe('password', () => {
    const login = (password: string) => api.post('/api/auth/login').send({ email: 'ravi@example.com', password })

    it('changes it when the current one is right', async () => {
      await api.post('/api/me/password').set('Cookie', ravi).send({ currentPassword: 'Encore@123', newPassword: 'Brand-new-1' }).expect(204)
      await login('Brand-new-1').expect(200)
      await login('Encore@123').expect(401)
    })

    it('refuses when the current one is wrong or missing', async () => {
      const wrong = await api.post('/api/me/password').set('Cookie', ravi).send({ currentPassword: 'guess', newPassword: 'Brand-new-1' }).expect(400)
      expect(wrong.body.error.fields).toHaveProperty('currentPassword')
      await api.post('/api/me/password').set('Cookie', ravi).send({ newPassword: 'Brand-new-1' }).expect(400)
      await login('Encore@123').expect(200)
    })

    it('refuses a short new password', async () => {
      const res = await api.post('/api/me/password').set('Cookie', ravi).send({ currentPassword: 'Encore@123', newPassword: 'short' }).expect(400)
      expect(res.body.error.fields).toHaveProperty('newPassword')
    })

    it('lets an account without a password set one', async () => {
      await db.pool.query(`UPDATE users SET password_hash = NULL WHERE email = 'ravi@example.com'`)
      expect((await api.get('/api/me/settings').set('Cookie', ravi)).body.settings.hasPassword).toBe(false)

      await api.post('/api/me/password').set('Cookie', ravi).send({ newPassword: 'Brand-new-1' }).expect(204)
      await login('Brand-new-1').expect(200)
    })
  })
})
