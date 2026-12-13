import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { PLACEHOLDER_CAPTCHA_TOKEN } from '../../src/modules/auth/captchaVerifier'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

/** The fully wired application (PostgreSQL repositories and all), exercised over HTTP. */
describe('auth API end to end on PostgreSQL', () => {
  let db: TestDatabase
  let emails: RecordingEmailSender
  let api: ReturnType<typeof request>

  beforeAll(async () => {
    db = await createTestDatabase()
  })
  beforeEach(async () => {
    await db.reset()
    emails = new RecordingEmailSender()
    // Pinned to the placeholder human check, whatever backend/.env says.
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', TURNSTILE_SECRET_KEY: '' })
    api = request(buildApplication({ config, pool: db.pool, emails }))
  })
  afterAll(() => db.close())

  const asha = { name: 'Asha Rao', email: 'Asha@Example.com', password: 'Encore@123' }

  it('answers 503 for Google sign-in until a Google client is configured', async () => {
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' })
    const unconfigured = request(buildApplication({ config, pool: db.pool, emails }))

    const res = await unconfigured.post('/api/auth/google').send({ code: 'popup-code' }).expect(503)
    expect(res.body.error.code).toBe('GOOGLE_SIGN_IN_UNAVAILABLE')
  })

  it('signs up, logs in and reads the profile', async () => {
    const signUp = await api.post('/api/auth/register').send(asha).expect(201)
    await api.post('/api/auth/check-email').send({ email: 'asha@example.com' }).expect(200, { exists: true })

    const login = await api.post('/api/auth/login').send({ email: 'asha@example.com', password: asha.password }).expect(200)
    const me = await api.get('/api/auth/me').set('Cookie', cookiePairFrom(login)).expect(200)
    expect(me.body.user).toEqual(signUp.body.user)
  })

  it('accepts the frontend placeholder human check after 3 failed logins', async () => {
    await api.post('/api/auth/register').send(asha).expect(201)
    for (let i = 0; i < 3; i++) await api.post('/api/auth/login').send({ email: asha.email, password: 'wrong' }).expect(401)

    await api.post('/api/auth/login').send({ email: asha.email, password: asha.password }).expect(403)
    await api.post('/api/auth/login').send({ email: asha.email, password: asha.password, captchaToken: PLACEHOLDER_CAPTCHA_TOKEN }).expect(200)
  })

  it('logs in with a magic link, once', async () => {
    await api.post('/api/auth/register').send(asha).expect(201)
    await api.post('/api/auth/magic-link').send({ email: asha.email }).expect(202)
    const token = emails.outbox[0].text.match(/token=([\w-]+)/)?.[1]

    await api.post('/api/auth/magic-link/verify').send({ token }).expect(200)
    await api.post('/api/auth/magic-link/verify').send({ token }).expect(400)
  })

  it('resets a password', async () => {
    await api.post('/api/auth/register').send(asha).expect(201)
    await api.post('/api/auth/forgot-password').send({ email: asha.email }).expect(202)
    const token = emails.outbox[0].text.match(/token=([\w-]+)/)?.[1]

    await api.post('/api/auth/reset-password').send({ token, password: 'Brand-new@456' }).expect(204)
    await api.post('/api/auth/login').send({ email: asha.email, password: 'Brand-new@456' }).expect(200)
    await api.post('/api/auth/login').send({ email: asha.email, password: asha.password }).expect(401)
  })

  it('reports the database as up', async () => {
    await api.get('/api/health').expect(200, { status: 'ok', database: 'up' })
  })
})
