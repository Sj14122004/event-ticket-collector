import { PgUserRepository } from '../../src/modules/auth/postgres/pgUserRepository'
import { PgWebAuthnChallengeRepository } from '../../src/modules/auth/postgres/pgWebAuthnChallengeRepository'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

describe('PgWebAuthnChallengeRepository', () => {
  let db: TestDatabase
  let challenges: PgWebAuthnChallengeRepository
  let ashaId: string
  const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000)

  beforeAll(async () => {
    db = await createTestDatabase()
    challenges = new PgWebAuthnChallengeRepository(db.pool)
  })
  beforeEach(async () => {
    await db.reset()
    ashaId = (await new PgUserRepository(db.pool).create({ name: 'Asha Rao', email: 'asha@example.com', passwordHash: 'h' })).id
  })
  afterAll(() => db.close())

  it('hands back a challenge once, then never again', async () => {
    const id = await challenges.create({ challenge: 'challenge-1', ceremony: 'registration', userId: ashaId, expiresAt: inMinutes(5) })

    await expect(challenges.consume(id, 'registration')).resolves.toEqual({ challenge: 'challenge-1', userId: ashaId })
    await expect(challenges.consume(id, 'registration')).resolves.toBeNull()
  })

  it('keeps login challenges without a user', async () => {
    const id = await challenges.create({ challenge: 'challenge-2', ceremony: 'authentication', userId: null, expiresAt: inMinutes(5) })
    await expect(challenges.consume(id, 'authentication')).resolves.toEqual({ challenge: 'challenge-2', userId: null })
  })

  it('will not hand a challenge to the other ceremony', async () => {
    const id = await challenges.create({ challenge: 'challenge-3', ceremony: 'registration', userId: ashaId, expiresAt: inMinutes(5) })
    await expect(challenges.consume(id, 'authentication')).resolves.toBeNull()
  })

  it('will not hand back an expired challenge', async () => {
    const id = await challenges.create({ challenge: 'challenge-4', ceremony: 'authentication', userId: null, expiresAt: inMinutes(-1) })
    await expect(challenges.consume(id, 'authentication')).resolves.toBeNull()
  })

  it('returns null for unknown ids, including ones that are not UUIDs', async () => {
    await expect(challenges.consume('00000000-0000-4000-8000-000000000000', 'authentication')).resolves.toBeNull()
    await expect(challenges.consume('not-a-uuid', 'authentication')).resolves.toBeNull()
  })

  it('lets only one of several simultaneous uses succeed', async () => {
    const id = await challenges.create({ challenge: 'challenge-5', ceremony: 'authentication', userId: null, expiresAt: inMinutes(5) })
    const results = await Promise.all([1, 2, 3].map(() => challenges.consume(id, 'authentication')))
    expect(results.filter(Boolean)).toHaveLength(1)
  })

  it('clears out challenges that expired long ago when new ones are made', async () => {
    await challenges.create({ challenge: 'stale', ceremony: 'authentication', userId: null, expiresAt: inMinutes(-120) })
    await challenges.create({ challenge: 'fresh', ceremony: 'authentication', userId: null, expiresAt: inMinutes(5) })

    const { rows } = await db.pool.query('SELECT challenge FROM webauthn_challenges')
    expect(rows.map((row) => row.challenge)).toEqual(['fresh'])
  })
})
