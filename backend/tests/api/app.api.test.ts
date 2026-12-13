import { createTestApp } from '../support/testApp'

describe('API plumbing', () => {
  it('reports healthy when the database answers', async () => {
    const { api } = createTestApp({ checkDatabase: async () => true })
    await api.get('/api/health').expect(200, { status: 'ok', database: 'up' })
  })

  it('reports unavailable when the database does not answer', async () => {
    const { api } = createTestApp({ checkDatabase: async () => false })
    await api.get('/api/health').expect(503, { status: 'unavailable', database: 'down' })
  })

  it('answers unknown routes with a JSON 404', async () => {
    const { api } = createTestApp()
    const res = await api.get('/api/nope').expect(404)
    expect(res.body.error.code).toBe('NOT_FOUND')
  })

  it('answers malformed JSON with a 400, not a crash', async () => {
    const { api } = createTestApp()
    const res = await api.post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":').expect(400)
    expect(res.body.error.code).toBe('INVALID_JSON')
  })

  it('refuses request bodies over 10 KB', async () => {
    const { api } = createTestApp()
    const res = await api.post('/api/auth/check-email').send({ email: `${'a'.repeat(11_000)}@example.com` }).expect(413)
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE')
  })

  it('limits repeated auth requests from one client', async () => {
    const { api } = createTestApp({ rateLimits: { windowMs: 60_000, authRequests: 3, apiRequests: 1000 } })
    for (let i = 0; i < 3; i++) await api.post('/api/auth/check-email').send({ email: 'a@example.com' }).expect(200)

    const res = await api.post('/api/auth/check-email').send({ email: 'a@example.com' }).expect(429)
    expect(res.body.error.code).toBe('TOO_MANY_REQUESTS')
  })

  it('allows the frontend origin to call the API', async () => {
    const { api } = createTestApp()
    const res = await api.get('/api/health').set('Origin', 'http://localhost:5173')
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173')
  })
})
