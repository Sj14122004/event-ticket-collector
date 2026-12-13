import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { SoftwareAuthenticator } from '../support/softwareAuthenticator'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

const ORIGIN = 'http://localhost:5173'
const challengeCookieFrom = (res: { headers: Record<string, unknown> }) =>
  ((res.headers['set-cookie'] as string[]) ?? []).find((cookie) => cookie.startsWith('encore_webauthn='))?.split(';')[0] ?? ''

/** The fully wired application (PostgreSQL repositories and all), exercised over HTTP. */
describe('passkeys end to end on PostgreSQL', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>

  beforeAll(async () => {
    db = await createTestDatabase()
  })
  beforeEach(async () => {
    await db.reset()
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', TURNSTILE_SECRET_KEY: '', RP_ID: 'localhost', RP_ORIGIN: ORIGIN })
    api = request(buildApplication({ config, pool: db.pool, emails: new RecordingEmailSender() }))
  })
  afterAll(() => db.close())

  it('saves a passkey, signs in with it, and removes it', async () => {
    const signUp = await api.post('/api/auth/register').send({ name: 'Asha Rao', email: 'asha@example.com', password: 'Encore@123' }).expect(201)
    const session = cookiePairFrom(signUp)
    const device = new SoftwareAuthenticator(ORIGIN, { synced: true })

    const registration = await api.post('/api/auth/passkeys/register/options').set('Cookie', session).expect(200)
    const saved = await api
      .post('/api/auth/passkeys/register/verify')
      .set('Cookie', [session, challengeCookieFrom(registration)])
      .send({ response: device.createCredential(registration.body.options), name: 'iPhone' })
      .expect(201)
    expect(saved.body.passkey).toMatchObject({ name: 'iPhone', synced: true, lastUsedAt: null })

    await api.post('/api/auth/logout').set('Cookie', session).expect(204)
    const login = await api.post('/api/auth/passkeys/login/options').expect(200)
    const signedIn = await api
      .post('/api/auth/passkeys/login/verify')
      .set('Cookie', challengeCookieFrom(login))
      .send({ response: device.getAssertion(login.body.options) })
      .expect(200)
    const me = await api.get('/api/auth/me').set('Cookie', cookiePairFrom(signedIn)).expect(200)
    expect(me.body.user).toEqual(signUp.body.user)

    const { body } = await api.get('/api/auth/passkeys').set('Cookie', cookiePairFrom(signedIn)).expect(200)
    expect(body.passkeys).toEqual([expect.objectContaining({ name: 'iPhone', lastUsedAt: expect.any(String) })])

    await api.delete(`/api/auth/passkeys/${saved.body.passkey.id}`).set('Cookie', cookiePairFrom(signedIn)).expect(204)
    const again = await api.post('/api/auth/passkeys/login/options')
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    await api
      .post('/api/auth/passkeys/login/verify')
      .set('Cookie', challengeCookieFrom(again))
      .send({ response: device.getAssertion(again.body.options) })
      .expect(401)
  })
})
