import { asha, createAuthHarness } from '../support/authServiceHarness'

/** Accounts whose email is on the ADMIN_EMAILS list are admins; everyone else is a normal user. */
describe('AuthService: admins from the admin email list', () => {
  it('makes a listed email an admin when it signs up, whatever its case', async () => {
    const { service, users, tokens } = createAuthHarness({ adminEmails: ['asha@example.com'] })

    const result = await service.register({ ...asha, email: 'Asha@Example.com' })

    expect(result.user.role).toBe('admin')
    expect(tokens.verify(result.token)?.role).toBe('admin')
    expect((await users.findById(result.user.id))?.role).toBe('admin')
  })

  it('makes an existing account an admin the next time it logs in', async () => {
    const before = createAuthHarness()
    await before.service.register(asha)
    const { service, users } = createAuthHarness({ adminEmails: ['asha@example.com'], users: before.users })

    const result = await service.login({ email: asha.email, password: asha.password })

    expect(result.user.role).toBe('admin')
    expect((await users.findById(result.user.id))?.role).toBe('admin')
  })

  it('leaves everyone else a normal user', async () => {
    const { service, tokens } = createAuthHarness({ adminEmails: ['boss@example.com'] })

    const result = await service.register(asha)

    expect(result.user.role).toBe('user')
    expect(tokens.verify(result.token)?.role).toBe('user')
  })
})
