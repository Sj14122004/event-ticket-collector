import { asha } from '../support/authServiceHarness'
import { cookiePairFrom, createTestApp, createTestAppWithAsha, sessionSetCookie } from '../support/testApp'

const THIRTY_DAYS_IN_SECONDS = 30 * 24 * 60 * 60

describe('session cookie', () => {
  it('login sets an HttpOnly, SameSite=Lax cookie and keeps the token out of the response body', async () => {
    const { api, tokens, ashaId } = await createTestAppWithAsha()
    const res = await api.post('/api/auth/login').send({ email: asha.email, password: asha.password }).expect(200)

    expect(res.body).toEqual({ user: { id: ashaId, name: 'Asha Rao', email: asha.email, role: 'user' } })
    const cookie = sessionSetCookie(res)
    expect(cookie).toMatch(/^encore_session=[^;]+;/)
    expect(cookie).toMatch(/; HttpOnly/)
    expect(cookie).toMatch(/; SameSite=Lax/)
    expect(cookie).toMatch(/; Path=\//)
    expect(cookie).not.toMatch(/; Secure/)
    expect(tokens.verify(cookiePairFrom(res).split('=')[1])?.userId).toBe(ashaId)
  })

  it('keeps a remembered login for 30 days, and any other only until the browser closes', async () => {
    const { api } = await createTestAppWithAsha()
    const remembered = await api.post('/api/auth/login').send({ email: asha.email, password: asha.password, rememberMe: true })
    const session = await api.post('/api/auth/login').send({ email: asha.email, password: asha.password })

    expect(sessionSetCookie(remembered)).toMatch(new RegExp(`; Max-Age=${THIRTY_DAYS_IN_SECONDS}`))
    expect(sessionSetCookie(session)).not.toMatch(/Max-Age|Expires/)
  })

  it('keeps a new account logged in for 7 days', async () => {
    const { api } = createTestApp()
    const res = await api.post('/api/auth/register').send(asha).expect(201)
    expect(sessionSetCookie(res)).toMatch(new RegExp(`; Max-Age=${7 * 24 * 60 * 60}`))
  })

  it('marks the cookie Secure when the app is served over HTTPS', async () => {
    const { api } = await createTestAppWithAsha({ secureCookies: true })
    const res = await api.post('/api/auth/login').send({ email: asha.email, password: asha.password })
    expect(sessionSetCookie(res)).toMatch(/; Secure/)
  })

  it('logs out by clearing the cookie', async () => {
    const { api, ashaCookie } = await createTestAppWithAsha()
    const res = await api.post('/api/auth/logout').set('Cookie', ashaCookie).expect(204)
    expect(sessionSetCookie(res)).toMatch(/^encore_session=;.*Expires=Thu, 01 Jan 1970/)
  })
})

describe('GET /api/auth/me', () => {
  it('returns the user the session cookie belongs to', async () => {
    const { api, ashaCookie, ashaId } = await createTestAppWithAsha()
    const res = await api.get('/api/auth/me').set('Cookie', ashaCookie).expect(200)
    expect(res.body.user).toEqual({ id: ashaId, name: 'Asha Rao', email: asha.email, role: 'user' })
  })

  it.each([
    ['no cookie', {}],
    ['a forged cookie', { Cookie: 'encore_session=not-a-real-token' }],
    ['only a Bearer header', { Authorization: 'Bearer from-somewhere' }],
  ])('returns 401 with %s', async (_case, headers: Record<string, string>) => {
    const { api } = await createTestAppWithAsha()
    const res = await api.get('/api/auth/me').set(headers).expect(401)
    expect(res.body.error.code).toBe('UNAUTHORIZED')
  })
})

describe('GET /api/auth/session', () => {
  it('returns the user the session cookie belongs to', async () => {
    const { api, ashaCookie, ashaId } = await createTestAppWithAsha()
    const res = await api.get('/api/auth/session').set('Cookie', ashaCookie).expect(200)
    expect(res.body).toEqual({ user: { id: ashaId, name: 'Asha Rao', email: asha.email, role: 'user' } })
  })

  it.each([
    ['no cookie', {}],
    ['a forged cookie', { Cookie: 'encore_session=not-a-real-token' }],
  ])('answers 200 with no user for %s, so a logged-out visit is not an error', async (_case, headers: Record<string, string>) => {
    const { api } = await createTestAppWithAsha()
    const res = await api.get('/api/auth/session').set(headers).expect(200)
    expect(res.body).toEqual({ user: null })
  })
})

describe('cross-site protection', () => {
  it('refuses a write that comes from another website', async () => {
    const { api } = await createTestAppWithAsha()
    const res = await api.post('/api/auth/login').set('Origin', 'https://evil.example').send({ email: asha.email, password: asha.password }).expect(403)
    expect(res.body.error.code).toBe('CROSS_SITE_REQUEST')
    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it('accepts writes from the frontend, and from clients that send no Origin', async () => {
    const { api } = await createTestAppWithAsha()
    await api.post('/api/auth/login').set('Origin', 'http://localhost:5173').send({ email: asha.email, password: asha.password }).expect(200)
    await api.post('/api/auth/login').send({ email: asha.email, password: asha.password }).expect(200)
  })

  it('lets the frontend send the cookie with cross-origin calls', async () => {
    const { api } = createTestApp()
    const res = await api.get('/api/health').set('Origin', 'http://localhost:5173')
    expect(res.headers['access-control-allow-credentials']).toBe('true')
  })
})
