import { PgUserRepository } from '../../src/modules/auth/postgres/pgUserRepository'
import { EmailTakenError } from '../../src/shared/errors'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

describe('PgUserRepository', () => {
  let db: TestDatabase
  let users: PgUserRepository
  const asha = { name: 'Asha Rao', email: 'asha@example.com', passwordHash: 'scrypt$hash' }

  beforeAll(async () => {
    db = await createTestDatabase()
    users = new PgUserRepository(db.pool)
  })
  beforeEach(() => db.reset())
  afterAll(() => db.close())

  it('creates a user with the default role and finds it by email and by id', async () => {
    const created = await users.create(asha)

    expect(created).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{36}$/), ...asha, role: 'user' })
    await expect(users.findByEmail('asha@example.com')).resolves.toEqual(created)
    await expect(users.findById(created.id)).resolves.toEqual(created)
  })

  it('returns null for unknown users, including ids that are not UUIDs', async () => {
    await expect(users.findByEmail('nobody@example.com')).resolves.toBeNull()
    await expect(users.findById('00000000-0000-4000-8000-000000000000')).resolves.toBeNull()
    await expect(users.findById('not-a-uuid')).resolves.toBeNull()
  })

  it('refuses a second account with the same email', async () => {
    await users.create(asha)
    await expect(users.create({ ...asha, name: 'Someone Else' })).rejects.toBeInstanceOf(EmailTakenError)
  })

  it('lets exactly one of two simultaneous sign-ups with the same email succeed', async () => {
    const results = await Promise.allSettled([users.create(asha), users.create(asha)])

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((result) => result.status === 'rejected')
    expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(EmailTakenError)
  })

  it('updates the password hash', async () => {
    const { id } = await users.create(asha)
    await users.updatePassword(id, 'scrypt$new-hash')
    await expect(users.findById(id)).resolves.toMatchObject({ passwordHash: 'scrypt$new-hash' })
  })
})
