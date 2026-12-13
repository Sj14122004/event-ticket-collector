import { asha } from '../support/authServiceHarness'
import { cookiePairFrom, createTestApp, createTestAppWithAsha } from '../support/testApp'
import { FakeCaptchaVerifier } from '../support/inMemoryAuthStores'

describe('POST /api/auth/check-email', () => {
  it('says whether an email has an account', async () => {
    const { api } = await createTestAppWithAsha()
    await api.post('/api/auth/check-email').send({ email: 'ASHA@example.com' }).expect(200, { exists: true })
    await api.post('/api/auth/check-email').send({ email: 'nobody@example.com' }).expect(200, { exists: false })
  })

  it('rejects an invalid email with a field error', async () => {
    const { api } = createTestApp()
    const res = await api.post('/api/auth/check-email').send({ email: 'not-an-email' }).expect(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(res.body.error.fields).toHaveProperty('email')
  })
})

describe('POST /api/auth/register', () => {
  it('creates the account, returns the public user and starts a session', async () => {
    const { api } = createTestApp()
    const res = await api.post('/api/auth/register').send(asha).expect(201)

    expect(res.body).toEqual({ user: { id: expect.any(String), name: 'Asha Rao', email: 'asha@example.com', role: 'user' } })
    const me = await api.get('/api/auth/me').set('Cookie', cookiePairFrom(res)).expect(200)
    expect(me.body.user.id).toBe(res.body.user.id)
  })

  it.each([
    ['a missing name', { ...asha, name: '' }, 'name'],
    ['an invalid email', { ...asha, email: 'asha-at-example' }, 'email'],
    ['a password under 8 characters', { ...asha, password: 'short' }, 'password'],
  ])('rejects %s', async (_case, body, field) => {
    const { api } = createTestApp()
    const res = await api.post('/api/auth/register').send(body).expect(400)
    expect(res.body.error.fields).toHaveProperty(field)
  })

  it('refuses an email that is already registered', async () => {
    const { api } = await createTestAppWithAsha()
    const res = await api.post('/api/auth/register').send(asha).expect(409)
    expect(res.body.error.code).toBe('EMAIL_TAKEN')
  })
})

describe('POST /api/auth/login', () => {
  it('logs in with the right password', async () => {
    const { api, ashaId } = await createTestAppWithAsha()
    const res = await api.post('/api/auth/login').send({ email: asha.email, password: asha.password, rememberMe: true }).expect(200)
    expect(res.body.user.id).toBe(ashaId)
    expect(cookiePairFrom(res)).toMatch(/^encore_session=.+/)
  })

  it('returns 401 with whether a human check is now needed', async () => {
    const { api } = await createTestAppWithAsha()
    const res = await api.post('/api/auth/login').send({ email: asha.email, password: 'wrong-password' }).expect(401)
    expect(res.body.error).toMatchObject({ code: 'INVALID_CREDENTIALS', captchaRequired: false })
  })

  it('returns 403 when the human check is required but missing, and accepts a passed check', async () => {
    const { api } = await createTestAppWithAsha()
    for (let i = 0; i < 3; i++) await api.post('/api/auth/login').send({ email: asha.email, password: 'wrong-password' })

    const blocked = await api.post('/api/auth/login').send({ email: asha.email, password: asha.password }).expect(403)
    expect(blocked.body.error.code).toBe('CAPTCHA_REQUIRED')

    await api
      .post('/api/auth/login')
      .send({ email: asha.email, password: asha.password, captchaToken: FakeCaptchaVerifier.VALID_TOKEN })
      .expect(200)
  })
})

describe('POST /api/auth/google', () => {
  const ashaOnGoogle = { googleId: 'google-sub-asha', email: 'asha@example.com', emailVerified: true, name: 'Asha Rao' }

  it('signs in with the code from Google and says whether the account is new', async () => {
    const { api, google, tokens } = createTestApp()
    google.willAccept('popup-code', ashaOnGoogle)

    const res = await api.post('/api/auth/google').send({ code: 'popup-code', rememberMe: true }).expect(200)
    expect(res.body).toEqual({
      user: { id: expect.any(String), name: 'Asha Rao', email: 'asha@example.com', role: 'user' },
      isNewAccount: true,
    })
    expect(tokens.verify(cookiePairFrom(res).split('=')[1])?.userId).toBe(res.body.user.id)
  })

  it('rejects a request without a code', async () => {
    const { api } = createTestApp()
    const res = await api.post('/api/auth/google').send({}).expect(400)
    expect(res.body.error.fields).toHaveProperty('code')
  })

  it('returns 401 when Google does not accept the code', async () => {
    const { api } = createTestApp()
    const res = await api.post('/api/auth/google').send({ code: 'made-up-code' }).expect(401)
    expect(res.body.error.code).toBe('GOOGLE_SIGN_IN_FAILED')
  })
})

describe('magic links', () => {
  it('accepts a request for any valid email without saying whether it exists', async () => {
    const { api, emails } = await createTestAppWithAsha()
    await api.post('/api/auth/magic-link').send({ email: asha.email }).expect(202)
    await api.post('/api/auth/magic-link').send({ email: 'nobody@example.com' }).expect(202)
    expect(emails.outbox).toHaveLength(1)
  })

  it('logs in with the emailed token, once', async () => {
    const { api, emails, ashaId } = await createTestAppWithAsha()
    await api.post('/api/auth/magic-link').send({ email: asha.email })
    const token = emails.outbox[0].text.match(/token=([\w-]+)/)?.[1]

    const res = await api.post('/api/auth/magic-link/verify').send({ token }).expect(200)
    expect(res.body).toEqual({ user: expect.objectContaining({ id: ashaId }) })
    expect(cookiePairFrom(res)).toMatch(/^encore_session=.+/)
    const again = await api.post('/api/auth/magic-link/verify').send({ token }).expect(400)
    expect(again.body.error.code).toBe('INVALID_OR_EXPIRED_TOKEN')
  })
})

describe('password reset', () => {
  it('resets the password with the emailed token', async () => {
    const { api, emails } = await createTestAppWithAsha()
    await api.post('/api/auth/forgot-password').send({ email: asha.email }).expect(202)
    const token = emails.outbox[0].text.match(/token=([\w-]+)/)?.[1]

    await api.post('/api/auth/reset-password').send({ token, password: 'Brand-new@456' }).expect(204)
    await api.post('/api/auth/login').send({ email: asha.email, password: 'Brand-new@456' }).expect(200)
  })

  it('rejects a new password under 8 characters', async () => {
    const { api } = createTestApp()
    const res = await api.post('/api/auth/reset-password').send({ token: 'anything', password: 'short' }).expect(400)
    expect(res.body.error.fields).toHaveProperty('password')
  })
})
