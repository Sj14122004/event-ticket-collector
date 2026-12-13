import { ScryptPasswordHasher } from '../../src/modules/auth/passwordHasher'
import { EmailTakenError } from '../../src/shared/errors'
import { asha, createAuthHarness } from '../support/authServiceHarness'

const DAY = 24 * 60 * 60 * 1000

describe('AuthService: email check and sign up', () => {
  it('reports that an unknown email has no account', async () => {
    const { service } = createAuthHarness()
    await expect(service.checkEmail('nobody@example.com')).resolves.toBe(false)
  })

  it('finds an account whatever the case or surrounding spaces of the email', async () => {
    const { service } = createAuthHarness()
    await service.register(asha)
    await expect(service.checkEmail('  ASHA@Example.com ')).resolves.toBe(true)
  })

  it('creates the user with a tidy name and lower-case email, and logs them in', async () => {
    const { service, tokens } = createAuthHarness()
    const result = await service.register({ name: '  Asha Rao ', email: ' Asha@Example.COM', password: 'Encore@123' })

    expect(result.user).toEqual({ id: expect.any(String), name: 'Asha Rao', email: 'asha@example.com', role: 'user' })
    expect(tokens.verify(result.token)).toEqual({ userId: result.user.id, role: 'user' })
  })

  it('stores a hash of the password, never the password itself', async () => {
    const { service, users } = createAuthHarness()
    const { user } = await service.register(asha)
    const stored = await users.findById(user.id)

    expect(stored?.passwordHash).not.toContain(asha.password)
    await expect(new ScryptPasswordHasher().verify(asha.password, stored?.passwordHash ?? '')).resolves.toBe(true)
  })

  it('rejects a second account for the same email, ignoring case', async () => {
    const { service } = createAuthHarness()
    await service.register(asha)
    await expect(service.register({ ...asha, email: 'ASHA@example.com' })).rejects.toBeInstanceOf(EmailTakenError)
  })

  it('keeps a new account logged in for 7 days', async () => {
    const { service, tokens } = createAuthHarness()
    const { token } = await service.register(asha)

    jest.useFakeTimers({ now: Date.now() + 6 * DAY })
    expect(tokens.verify(token)).not.toBeNull()
    jest.setSystemTime(Date.now() + 2 * DAY) // day 8
    expect(tokens.verify(token)).toBeNull()
    jest.useRealTimers()
  })
})
