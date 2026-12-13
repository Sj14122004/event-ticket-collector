import { InvalidCredentialsError, InvalidTokenError, UnauthorizedError } from '../../src/shared/errors'
import { asha, createAuthHarness, TEST_APP_URL } from '../support/authServiceHarness'

const MINUTE = 60 * 1000

async function harnessWithAsha() {
  const harness = createAuthHarness()
  const { user } = await harness.service.register(asha)
  return { ...harness, ashaId: user.id }
}

/** Pulls the token out of the link in an email body. */
function tokenFromLink(text: string, path: string): string {
  const match = text.match(new RegExp(`${TEST_APP_URL}${path}\\?token=([A-Za-z0-9_-]+)`))
  if (!match) throw new Error(`No ${path} link in email:\n${text}`)
  return match[1]
}

describe('AuthService: magic links', () => {
  async function emailedMagicToken() {
    const harness = await harnessWithAsha()
    await harness.service.requestMagicLink(asha.email)
    return { ...harness, token: tokenFromLink(harness.emails.outbox[0].text, '/magic-link') }
  }

  it('emails a sign-in link to a registered user', async () => {
    const { service, emails } = await harnessWithAsha()
    await service.requestMagicLink('  ASHA@example.com')

    expect(emails.outbox).toHaveLength(1)
    expect(emails.outbox[0].to).toBe('asha@example.com')
    expect(emails.outbox[0].text).toContain(`${TEST_APP_URL}/magic-link?token=`)
  })

  it('quietly sends nothing for an unknown email', async () => {
    const { service, emails } = await harnessWithAsha()
    await expect(service.requestMagicLink('nobody@example.com')).resolves.toBeUndefined()
    expect(emails.outbox).toHaveLength(0)
  })

  it('logs the user in with the emailed link', async () => {
    const { service, tokens, token, ashaId } = await emailedMagicToken()
    const result = await service.verifyMagicLink(token)

    expect(result.user).toMatchObject({ id: ashaId, email: asha.email })
    expect(tokens.verify(result.token)?.userId).toBe(ashaId)
  })

  it('works only once', async () => {
    const { service, token } = await emailedMagicToken()
    await service.verifyMagicLink(token)
    await expect(service.verifyMagicLink(token)).rejects.toBeInstanceOf(InvalidTokenError)
  })

  it('works for 15 minutes', async () => {
    const { service, token, advanceTime } = await emailedMagicToken()
    advanceTime(14 * MINUTE)
    await expect(service.verifyMagicLink(token)).resolves.toHaveProperty('token')
  })

  it('expires after 15 minutes', async () => {
    const { service, token, advanceTime } = await emailedMagicToken()
    advanceTime(15 * MINUTE + 1000)
    await expect(service.verifyMagicLink(token)).rejects.toBeInstanceOf(InvalidTokenError)
  })

  it('rejects a made-up token', async () => {
    const { service } = await harnessWithAsha()
    await expect(service.verifyMagicLink('made-up-token')).rejects.toBeInstanceOf(InvalidTokenError)
  })

  it('stores only a hash of the emailed token', async () => {
    const { oneTimeTokens, token } = await emailedMagicToken()
    expect(oneTimeTokens.tokens.size).toBe(1)
    expect(oneTimeTokens.tokens.has(token)).toBe(false)
  })
})

describe('AuthService: password reset', () => {
  const newPassword = 'Brand-new@456'

  async function emailedResetToken() {
    const harness = await harnessWithAsha()
    await harness.service.requestPasswordReset(asha.email)
    return { ...harness, token: tokenFromLink(harness.emails.outbox[0].text, '/reset-password') }
  }

  it('emails a reset link to a registered user', async () => {
    const { emails } = await emailedResetToken()
    expect(emails.outbox).toHaveLength(1)
    expect(emails.outbox[0].to).toBe(asha.email)
  })

  it('quietly sends nothing for an unknown email', async () => {
    const { service, emails } = await harnessWithAsha()
    await expect(service.requestPasswordReset('nobody@example.com')).resolves.toBeUndefined()
    expect(emails.outbox).toHaveLength(0)
  })

  it('replaces the password: the new one works and the old one stops working', async () => {
    const { service, token } = await emailedResetToken()
    await service.resetPassword(token, newPassword)

    await expect(service.login({ email: asha.email, password: newPassword })).resolves.toHaveProperty('token')
    await expect(service.login({ email: asha.email, password: asha.password })).rejects.toBeInstanceOf(InvalidCredentialsError)
  })

  it('lifts the human check left by earlier failed logins', async () => {
    const { service, token } = await emailedResetToken()
    for (let i = 0; i < 3; i++) await service.login({ email: asha.email, password: 'wrong' }).catch(() => undefined)

    await service.resetPassword(token, newPassword)
    await expect(service.login({ email: asha.email, password: newPassword })).resolves.toHaveProperty('token')
  })

  it('works only once', async () => {
    const { service, token } = await emailedResetToken()
    await service.resetPassword(token, newPassword)
    await expect(service.resetPassword(token, 'Another@789')).rejects.toBeInstanceOf(InvalidTokenError)
  })

  it('expires after 30 minutes', async () => {
    const { service, token, advanceTime } = await emailedResetToken()
    advanceTime(30 * MINUTE + 1000)
    await expect(service.resetPassword(token, newPassword)).rejects.toBeInstanceOf(InvalidTokenError)
  })

  it('cannot be used as a magic link', async () => {
    const { service, token } = await emailedResetToken()
    await expect(service.verifyMagicLink(token)).rejects.toBeInstanceOf(InvalidTokenError)
  })
})

describe('AuthService: profile', () => {
  it('returns the public profile of a user', async () => {
    const { service, ashaId } = await harnessWithAsha()
    await expect(service.getProfile(ashaId)).resolves.toEqual({ id: ashaId, name: 'Asha Rao', email: asha.email, role: 'user' })
  })

  it('rejects a user that no longer exists', async () => {
    const { service } = await harnessWithAsha()
    await expect(service.getProfile('00000000-0000-4000-8000-000000000000')).rejects.toBeInstanceOf(UnauthorizedError)
  })
})
