import { PgOneTimeTokenRepository } from '../../src/modules/auth/postgres/pgOneTimeTokenRepository'
import { PgUserRepository } from '../../src/modules/auth/postgres/pgUserRepository'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

describe('PgOneTimeTokenRepository', () => {
  let db: TestDatabase
  let tokens: PgOneTimeTokenRepository
  let userId: string
  const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000)

  beforeAll(async () => {
    db = await createTestDatabase()
    tokens = new PgOneTimeTokenRepository(db.pool)
  })
  beforeEach(async () => {
    await db.reset()
    userId = (await new PgUserRepository(db.pool).create({ name: 'Asha Rao', email: 'asha@example.com', passwordHash: 'h' })).id
  })
  afterAll(() => db.close())

  it('hands back the user id once, then never again', async () => {
    await tokens.create({ userId, purpose: 'magic_link', tokenHash: 'hash-1', expiresAt: inMinutes(15) })

    await expect(tokens.consume('hash-1', 'magic_link')).resolves.toBe(userId)
    await expect(tokens.consume('hash-1', 'magic_link')).resolves.toBeNull()
  })

  it('will not consume a token meant for something else', async () => {
    await tokens.create({ userId, purpose: 'password_reset', tokenHash: 'hash-2', expiresAt: inMinutes(30) })
    await expect(tokens.consume('hash-2', 'magic_link')).resolves.toBeNull()
  })

  it('will not consume an expired token', async () => {
    await tokens.create({ userId, purpose: 'magic_link', tokenHash: 'hash-3', expiresAt: inMinutes(-1) })
    await expect(tokens.consume('hash-3', 'magic_link')).resolves.toBeNull()
  })

  it('returns null for an unknown token', async () => {
    await expect(tokens.consume('no-such-hash', 'magic_link')).resolves.toBeNull()
  })

  it('lets only one of several simultaneous uses succeed', async () => {
    await tokens.create({ userId, purpose: 'magic_link', tokenHash: 'hash-4', expiresAt: inMinutes(15) })
    const results = await Promise.all(Array.from({ length: 5 }, () => tokens.consume('hash-4', 'magic_link')))
    expect(results.filter((result) => result === userId)).toHaveLength(1)
  })
})
