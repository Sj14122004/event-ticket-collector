import { loadConfig } from '../../src/config/env'

const SECRET = 'a-jwt-secret-that-is-definitely-32-chars-long'
/** Production settings that pass every check except the human check, which each test adds or leaves out. */
const PRODUCTION = { NODE_ENV: 'production', JWT_SECRET: SECRET, RP_ID: 'encore.example', RP_ORIGIN: 'https://encore.example' }

describe('loadConfig', () => {
  it('reads every setting from the environment', () => {
    const config = loadConfig({
      NODE_ENV: 'development',
      PORT: '5000',
      CORS_ORIGIN: 'http://localhost:5173, https://encore.example',
      APP_URL: 'https://encore.example',
      DB_HOST: 'db.internal',
      DB_PORT: '6543',
      DB_USER: 'encore',
      DB_PASSWORD: 's3cret',
      DB_NAME: 'encore_prod',
      DB_TEST_NAME: 'encore_test',
      DB_POOL_MAX: '40',
      JWT_SECRET: SECRET,
      WEB_CONCURRENCY: '4',
      TRUST_PROXY: '1',
      RATE_LIMIT_WINDOW_MS: '30000',
      RATE_LIMIT_AUTH: '10',
      RATE_LIMIT_API: '300',
      GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'google-secret',
      RP_ID: 'encore.example',
      RP_ORIGIN: 'https://encore.example, https://www.encore.example',
      RP_NAME: 'Encore Tickets',
    })

    expect(config).toEqual({
      env: 'development',
      port: 5000,
      corsOrigins: ['http://localhost:5173', 'https://encore.example'],
      appUrl: 'https://encore.example',
      database: { host: 'db.internal', port: 6543, user: 'encore', password: 's3cret', name: 'encore_prod', testName: 'encore_test', poolMax: 40 },
      jwtSecret: SECRET,
      webConcurrency: 4,
      trustProxy: 1,
      rateLimits: { windowMs: 30000, authRequests: 10, apiRequests: 300 },
      turnstileSecretKey: undefined,
      google: { clientId: 'client-id.apps.googleusercontent.com', clientSecret: 'google-secret' },
      sessionCookie: { secure: false },
      adminEmails: [],
      relyingParty: { id: 'encore.example', name: 'Encore Tickets', origins: ['https://encore.example', 'https://www.encore.example'] },
    })
  })

  it('fills in sensible defaults for optional settings', () => {
    const config = loadConfig({ JWT_SECRET: SECRET })
    expect(config).toMatchObject({
      env: 'development',
      port: 4000,
      corsOrigins: ['http://localhost:5173'],
      database: { host: 'localhost', port: 5432, user: 'postgres', name: 'event_booking', poolMax: 20 },
      webConcurrency: 1,
      trustProxy: false,
      rateLimits: { windowMs: 60000, authRequests: 20, apiRequests: 600 },
      relyingParty: { id: 'localhost', name: 'Encore', origins: ['http://localhost:5173'] },
    })
  })

  it('lists every missing or invalid setting in one error', () => {
    expect(() => loadConfig({ DB_PORT: 'not-a-number' })).toThrow(/JWT_SECRET[\s\S]*DB_PORT|DB_PORT[\s\S]*JWT_SECRET/)
  })

  it('leaves Google sign-in off when its settings are missing or blank', () => {
    expect(loadConfig({ JWT_SECRET: SECRET }).google).toBeUndefined()
    expect(loadConfig({ JWT_SECRET: SECRET, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: ' ' }).google).toBeUndefined()
  })

  it('needs both the Google client id and secret', () => {
    expect(() => loadConfig({ JWT_SECRET: SECRET, GOOGLE_CLIENT_ID: 'client-id' })).toThrow(/GOOGLE_CLIENT_SECRET/)
    expect(() => loadConfig({ JWT_SECRET: SECRET, GOOGLE_CLIENT_SECRET: 'google-secret' })).toThrow(/GOOGLE_CLIENT_ID/)
  })

  it('sends email through Gmail SMTP when a login is set, from the Gmail address by default', () => {
    const config = loadConfig({ JWT_SECRET: SECRET, SMTP_USER: 'encore.tickets@gmail.com', SMTP_PASS: 'abcd efgh ijkl mnop' })
    expect(config.email).toEqual({
      host: 'smtp.gmail.com',
      port: 465,
      user: 'encore.tickets@gmail.com',
      // Gmail shows app passwords in groups of four; the spaces are not part of it.
      pass: 'abcdefghijklmnop',
      from: 'Encore <encore.tickets@gmail.com>',
    })
  })

  it('lets the mail server and sender name be changed', () => {
    const config = loadConfig({
      JWT_SECRET: SECRET,
      SMTP_HOST: 'smtp-relay.brevo.com',
      SMTP_PORT: '587',
      SMTP_USER: 'login@brevo',
      SMTP_PASS: 'key',
      EMAIL_FROM: 'Encore <tickets@encore.example>',
    })
    expect(config.email).toEqual({ host: 'smtp-relay.brevo.com', port: 587, user: 'login@brevo', pass: 'key', from: 'Encore <tickets@encore.example>' })
  })

  it('prints emails to the log when no mail login is set', () => {
    expect(loadConfig({ JWT_SECRET: SECRET }).email).toBeUndefined()
    expect(loadConfig({ JWT_SECRET: SECRET, SMTP_USER: ' ', SMTP_PASS: '' }).email).toBeUndefined()
  })

  it('needs both the mail login and password', () => {
    expect(() => loadConfig({ JWT_SECRET: SECRET, SMTP_USER: 'encore.tickets@gmail.com' })).toThrow(/SMTP_PASS/)
    expect(() => loadConfig({ JWT_SECRET: SECRET, SMTP_PASS: 'abcd' })).toThrow(/SMTP_USER/)
  })

  it('takes card payments through Stripe when a secret key is set', () => {
    const config = loadConfig({ JWT_SECRET: SECRET, STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_WEBHOOK_SECRET: 'whsec_456' })
    expect(config.stripe).toEqual({ secretKey: 'sk_test_123', webhookSecret: 'whsec_456' })
    expect(loadConfig({ JWT_SECRET: SECRET, STRIPE_SECRET_KEY: 'sk_test_123' }).stripe).toEqual({ secretKey: 'sk_test_123', webhookSecret: undefined })
  })

  it('reads the admin emails as a tidy lower-case list, empty by default', () => {
    expect(loadConfig({ JWT_SECRET: SECRET, ADMIN_EMAILS: ' Asha@Example.com , ravi@example.com,' }).adminEmails).toEqual(['asha@example.com', 'ravi@example.com'])
    expect(loadConfig({ JWT_SECRET: SECRET }).adminEmails).toEqual([])
  })

  it('books without payment when no Stripe key is set', () => {
    expect(loadConfig({ JWT_SECRET: SECRET }).stripe).toBeUndefined()
    expect(loadConfig({ JWT_SECRET: SECRET, STRIPE_SECRET_KEY: ' ' }).stripe).toBeUndefined()
  })

  it('wants a Stripe secret key, not the publishable one, and a webhook secret only with a key', () => {
    expect(() => loadConfig({ JWT_SECRET: SECRET, STRIPE_SECRET_KEY: 'pk_test_123' })).toThrow(/STRIPE_SECRET_KEY/)
    expect(() => loadConfig({ JWT_SECRET: SECRET, STRIPE_WEBHOOK_SECRET: 'whsec_456' })).toThrow(/STRIPE_SECRET_KEY/)
  })

  it('treats a blank TURNSTILE_SECRET_KEY as not set (the placeholder human check)', () => {
    expect(loadConfig({ JWT_SECRET: SECRET, TURNSTILE_SECRET_KEY: '' }).turnstileSecretKey).toBeUndefined()
    expect(loadConfig({ JWT_SECRET: SECRET, TURNSTILE_SECRET_KEY: ' turnstile-secret ' }).turnstileSecretKey).toBe('turnstile-secret')
  })

  it('marks the session cookie Secure in production, where the site runs on HTTPS', () => {
    const production = loadConfig({ ...PRODUCTION, TURNSTILE_SECRET_KEY: 'key' })
    expect(production.sessionCookie).toEqual({ secure: true })
  })

  it('refuses to run in production with the placeholder human check', () => {
    expect(() => loadConfig(PRODUCTION)).toThrow(/TURNSTILE_SECRET_KEY/)
    expect(() => loadConfig({ ...PRODUCTION, TURNSTILE_SECRET_KEY: ' ' })).toThrow(/TURNSTILE_SECRET_KEY/)
    expect(loadConfig({ ...PRODUCTION, TURNSTILE_SECRET_KEY: 'key' }).env).toBe('production')
  })

  it('wants the passkey RP ID as a bare domain', () => {
    expect(() => loadConfig({ JWT_SECRET: SECRET, RP_ID: 'https://encore.example' })).toThrow(/RP_ID/)
    expect(() => loadConfig({ JWT_SECRET: SECRET, RP_ID: 'encore.example:443' })).toThrow(/RP_ID/)
  })

  it('only accepts passkey origins on the RP ID or its subdomains', () => {
    const onDomain = { JWT_SECRET: SECRET, RP_ID: 'encore.example' }
    expect(loadConfig({ ...onDomain, RP_ORIGIN: 'https://tickets.encore.example' }).relyingParty.origins).toEqual(['https://tickets.encore.example'])
    expect(() => loadConfig({ ...onDomain, RP_ORIGIN: 'https://encore-example.evil' })).toThrow(/RP_ORIGIN/)
    expect(() => loadConfig({ ...onDomain, RP_ORIGIN: 'https://notencore.example' })).toThrow(/RP_ORIGIN/)
    expect(() => loadConfig({ ...onDomain, RP_ORIGIN: 'https://encore.example/login' })).toThrow(/RP_ORIGIN/)
    expect(() => loadConfig({ ...onDomain, RP_ORIGIN: 'not a url' })).toThrow(/RP_ORIGIN/)
  })

  it('refuses to run in production with localhost passkey settings or plain-HTTP origins', () => {
    const production = { NODE_ENV: 'production', JWT_SECRET: SECRET, TURNSTILE_SECRET_KEY: 'key' }
    expect(() => loadConfig(production)).toThrow(/RP_ID/)
    expect(() => loadConfig({ ...production, RP_ID: 'encore.example', RP_ORIGIN: 'http://encore.example' })).toThrow(/RP_ORIGIN/)
  })

  it('fills the frontend address, CORS, email links and passkey settings from one FRONTEND_URL', () => {
    const config = loadConfig({ NODE_ENV: 'production', JWT_SECRET: SECRET, TURNSTILE_SECRET_KEY: 'k', FRONTEND_URL: 'https://encore-web.onrender.com/' })

    expect(config.appUrl).toBe('https://encore-web.onrender.com')
    expect(config.corsOrigins).toEqual(['https://encore-web.onrender.com'])
    expect(config.relyingParty).toMatchObject({ id: 'encore-web.onrender.com', origins: ['https://encore-web.onrender.com'] })
  })

  it('lets the specific settings override FRONTEND_URL', () => {
    const config = loadConfig({ JWT_SECRET: SECRET, FRONTEND_URL: 'https://encore.example', CORS_ORIGIN: 'https://a.encore.example, https://encore.example' })
    expect(config.corsOrigins).toEqual(['https://a.encore.example', 'https://encore.example'])
    expect(config.appUrl).toBe('https://encore.example')
  })

  it('refuses a FRONTEND_URL that is not a web address', () => {
    expect(() => loadConfig({ JWT_SECRET: SECRET, FRONTEND_URL: 'encore-web' })).toThrow(/FRONTEND_URL/)
  })
})
