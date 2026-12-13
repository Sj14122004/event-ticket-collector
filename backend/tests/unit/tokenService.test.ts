import { JwtTokenService } from '../../src/modules/auth/tokenService'

const SECRET = 'test-secret-that-is-at-least-32-characters-long'
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

describe('JwtTokenService', () => {
  const tokens = new JwtTokenService(SECRET)
  const user = { id: '7f1c2a9e-0000-4000-8000-000000000001', role: 'user' as const }

  afterEach(() => jest.useRealTimers())

  it('reads back who the token was issued to', () => {
    const token = tokens.issue(user, { rememberMe: false })
    expect(tokens.verify(token)).toEqual({ userId: user.id, role: 'user' })
  })

  it('rejects a token signed with a different secret', () => {
    const forged = new JwtTokenService('another-secret-that-is-also-32-characters').issue(user, { rememberMe: false })
    expect(tokens.verify(forged)).toBeNull()
  })

  it('rejects a token whose payload was edited', () => {
    const [header, , signature] = tokens.issue(user, { rememberMe: false }).split('.')
    const adminPayload = Buffer.from(JSON.stringify({ sub: user.id, role: 'admin' })).toString('base64url')
    expect(tokens.verify(`${header}.${adminPayload}.${signature}`)).toBeNull()
  })

  it('rejects garbage', () => {
    expect(tokens.verify('not.a.token')).toBeNull()
  })

  it('expires after a day without "remember me"', () => {
    jest.useFakeTimers({ now: new Date('2026-12-13T10:00:00Z') })
    const token = tokens.issue(user, { rememberMe: false })

    jest.setSystemTime(Date.now() + 23 * HOUR)
    expect(tokens.verify(token)).not.toBeNull()
    jest.setSystemTime(Date.now() + 2 * HOUR)
    expect(tokens.verify(token)).toBeNull()
  })

  it('lasts 30 days with "remember me"', () => {
    jest.useFakeTimers({ now: new Date('2026-12-13T10:00:00Z') })
    const token = tokens.issue(user, { rememberMe: true })

    jest.setSystemTime(Date.now() + 29 * DAY)
    expect(tokens.verify(token)).not.toBeNull()
    jest.setSystemTime(Date.now() + 2 * DAY)
    expect(tokens.verify(token)).toBeNull()
  })

  it('refuses to start with a short, guessable secret', () => {
    expect(() => new JwtTokenService('short')).toThrow(/at least 32 characters/)
  })
})
