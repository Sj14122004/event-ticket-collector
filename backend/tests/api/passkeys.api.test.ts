import { TEST_RELYING_PARTY } from '../support/authServiceHarness'
import { SoftwareAuthenticator } from '../support/softwareAuthenticator'
import { cookiePairFrom, createTestAppWithAsha, sessionSetCookie } from '../support/testApp'

const THIRTY_DAYS_IN_SECONDS = 30 * 24 * 60 * 60
const PASSKEYS = '/api/auth/passkeys'

type ResponseWithHeaders = { headers: Record<string, unknown> }
const challengeSetCookie = (res: ResponseWithHeaders) =>
  ((res.headers['set-cookie'] as string[] | undefined) ?? []).find((cookie) => cookie.startsWith('encore_webauthn='))
const challengeCookieFrom = (res: ResponseWithHeaders) => {
  const cookie = challengeSetCookie(res)
  if (!cookie) throw new Error('The response set no challenge cookie')
  return cookie.split(';')[0]
}

beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}))
afterEach(() => jest.restoreAllMocks())

async function setUp(options: { secureCookies?: boolean } = {}) {
  const testApp = await createTestAppWithAsha(options)
  const { api, ashaCookie } = testApp
  const device = new SoftwareAuthenticator(TEST_RELYING_PARTY.origins[0])

  /** Runs the whole registration ceremony and expects the passkey to be saved. */
  const savePasskey = async (name = 'Laptop') => {
    const start = await api.post(`${PASSKEYS}/register/options`).set('Cookie', ashaCookie).expect(200)
    return api
      .post(`${PASSKEYS}/register/verify`)
      .set('Cookie', [ashaCookie, challengeCookieFrom(start)])
      .send({ response: device.createCredential(start.body.options), name })
      .expect(201)
  }
  return { ...testApp, device, savePasskey }
}

describe('saving a passkey', () => {
  it('hands out registration options with the challenge id in a short-lived HttpOnly cookie', async () => {
    const { api, ashaCookie } = await setUp()

    const res = await api.post(`${PASSKEYS}/register/options`).set('Cookie', ashaCookie).expect(200)

    expect(res.body.options).toMatchObject({ rp: { id: TEST_RELYING_PARTY.id }, user: { name: 'asha@example.com' }, challenge: expect.any(String) })
    const cookie = challengeSetCookie(res)
    expect(cookie).toMatch(/^encore_webauthn=[^;]+;/)
    expect(cookie).toMatch(/; Max-Age=300/)
    expect(cookie).toMatch(/; Path=\/api\/auth\/passkeys/)
    expect(cookie).toMatch(/; HttpOnly/)
    expect(cookie).toMatch(/; SameSite=Strict/)
    expect(cookie).not.toMatch(/; Secure/)
  })

  it('marks the challenge cookie Secure when served over HTTPS', async () => {
    const { api, ashaCookie } = await setUp({ secureCookies: true })
    const res = await api.post(`${PASSKEYS}/register/options`).set('Cookie', ashaCookie).expect(200)
    expect(challengeSetCookie(res)).toMatch(/; Secure/)
  })

  it('saves the passkey, clears the challenge cookie and lists the passkey', async () => {
    const { api, ashaCookie, savePasskey } = await setUp()

    const saved = await savePasskey('Laptop')

    expect(saved.body.passkey).toEqual({ id: expect.any(String), name: 'Laptop', createdAt: expect.any(String), lastUsedAt: null, synced: false })
    expect(challengeSetCookie(saved)).toMatch(/^encore_webauthn=;.*Expires=Thu, 01 Jan 1970/)
    const list = await api.get(PASSKEYS).set('Cookie', ashaCookie).expect(200)
    expect(list.body).toEqual({ passkeys: [saved.body.passkey] })
  })

  it('refuses a passkey made for another website', async () => {
    const { api, ashaCookie, device } = await setUp()
    const start = await api.post(`${PASSKEYS}/register/options`).set('Cookie', ashaCookie)

    const res = await api
      .post(`${PASSKEYS}/register/verify`)
      .set('Cookie', [ashaCookie, challengeCookieFrom(start)])
      .send({ response: device.createCredential(start.body.options, { origin: 'https://evil.test' }) })
      .expect(400)

    expect(res.body.error.code).toBe('PASSKEY_NOT_VERIFIED')
  })

  it('answers PASSKEY_CHALLENGE_EXPIRED when the challenge cookie is missing', async () => {
    const { api, ashaCookie, device } = await setUp()
    const start = await api.post(`${PASSKEYS}/register/options`).set('Cookie', ashaCookie)

    const res = await api
      .post(`${PASSKEYS}/register/verify`)
      .set('Cookie', ashaCookie)
      .send({ response: device.createCredential(start.body.options) })
      .expect(400)

    expect(res.body.error.code).toBe('PASSKEY_CHALLENGE_EXPIRED')
  })

  it.each([
    ['no response', {}],
    ['a response of the wrong shape', { response: { id: 'abc', type: 'public-key' } }],
    ['a name that is too long', { response: { id: 'a', rawId: 'a', type: 'public-key', response: { clientDataJSON: 'a', attestationObject: 'a' } }, name: 'x'.repeat(61) }],
  ])('rejects %s with a validation error', async (_case, body) => {
    const { api, ashaCookie } = await setUp()
    const res = await api.post(`${PASSKEYS}/register/verify`).set('Cookie', ashaCookie).send(body).expect(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it.each([
    ['GET', PASSKEYS],
    ['POST', `${PASSKEYS}/register/options`],
    ['POST', `${PASSKEYS}/register/verify`],
    ['DELETE', `${PASSKEYS}/00000000-0000-4000-8000-000000000000`],
  ])('%s %s needs a signed-in user', async (method, path) => {
    const { api } = await setUp()
    const res = await api[method.toLowerCase() as 'get' | 'post' | 'delete'](path).expect(401)
    expect(res.body.error.code).toBe('UNAUTHORIZED')
  })
})

describe('signing in with a passkey', () => {
  it('signs in with a remembered session cookie and clears the challenge cookie', async () => {
    const { api, ashaId, device, savePasskey } = await setUp()
    await savePasskey()

    const start = await api.post(`${PASSKEYS}/login/options`).expect(200)
    expect(start.body.options).toMatchObject({ rpId: TEST_RELYING_PARTY.id, userVerification: 'required' })
    const res = await api
      .post(`${PASSKEYS}/login/verify`)
      .set('Cookie', challengeCookieFrom(start))
      .send({ response: device.getAssertion(start.body.options) })
      .expect(200)

    expect(res.body).toEqual({ user: { id: ashaId, name: 'Asha Rao', email: 'asha@example.com', role: 'user' } })
    expect(sessionSetCookie(res)).toMatch(new RegExp(`; Max-Age=${THIRTY_DAYS_IN_SECONDS}`))
    expect(challengeSetCookie(res)).toMatch(/^encore_webauthn=;/)
    await api.get('/api/auth/me').set('Cookie', cookiePairFrom(res)).expect(200)
  })

  it('refuses a passkey from another website and starts no session', async () => {
    const { api, device, savePasskey } = await setUp()
    await savePasskey()
    const start = await api.post(`${PASSKEYS}/login/options`)

    const res = await api
      .post(`${PASSKEYS}/login/verify`)
      .set('Cookie', challengeCookieFrom(start))
      .send({ response: device.getAssertion(start.body.options, { origin: 'https://evil.test' }) })
      .expect(401)

    expect(res.body.error.code).toBe('PASSKEY_SIGN_IN_FAILED')
    expect(sessionSetCookie(res)).toBeUndefined()
  })

  it('answers PASSKEY_CHALLENGE_EXPIRED when the challenge cookie is missing', async () => {
    const { api, device, savePasskey } = await setUp()
    await savePasskey()
    const start = await api.post(`${PASSKEYS}/login/options`)

    const res = await api.post(`${PASSKEYS}/login/verify`).send({ response: device.getAssertion(start.body.options) }).expect(400)
    expect(res.body.error.code).toBe('PASSKEY_CHALLENGE_EXPIRED')
  })

  it('rejects a response of the wrong shape with a validation error', async () => {
    const { api } = await setUp()
    const start = await api.post(`${PASSKEYS}/login/options`)

    const res = await api
      .post(`${PASSKEYS}/login/verify`)
      .set('Cookie', challengeCookieFrom(start))
      .send({ response: { id: 'abc', rawId: 'abc', type: 'public-key', response: { clientDataJSON: 'abc' } } })
      .expect(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })
})

describe('removing a passkey', () => {
  it('removes one of your passkeys, and 404s for one that is not yours or not there', async () => {
    const { api, ashaCookie, savePasskey } = await setUp()
    const { body } = await savePasskey()

    await api.delete(`${PASSKEYS}/${body.passkey.id}`).set('Cookie', ashaCookie).expect(204)
    await api.get(PASSKEYS).set('Cookie', ashaCookie).expect(200, { passkeys: [] })
    const again = await api.delete(`${PASSKEYS}/${body.passkey.id}`).set('Cookie', ashaCookie).expect(404)
    expect(again.body.error.code).toBe('NOT_FOUND')
  })
})
