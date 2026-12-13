import { PgLoginFailureRepository } from '../../src/modules/auth/postgres/pgLoginFailureRepository'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

describe('PgLoginFailureRepository', () => {
  let db: TestDatabase
  let failures: PgLoginFailureRepository
  const email = 'asha@example.com'

  /** Moves this email's last failure into the past, as if time had passed. */
  const ageFailures = (minutes: number) =>
    db.pool.query(`UPDATE login_failures SET last_failed_at = now() - make_interval(mins => $2) WHERE email = $1`, [email, minutes])

  beforeAll(async () => {
    db = await createTestDatabase()
    failures = new PgLoginFailureRepository(db.pool)
  })
  beforeEach(() => db.reset())
  afterAll(() => db.close())

  it('counts failures per email', async () => {
    await expect(failures.recordFailure(email)).resolves.toBe(1)
    await expect(failures.recordFailure(email)).resolves.toBe(2)
    await expect(failures.countRecent(email)).resolves.toBe(2)
    await expect(failures.countRecent('other@example.com')).resolves.toBe(0)
  })

  it('forgets failures after 15 quiet minutes', async () => {
    await failures.recordFailure(email)
    await failures.recordFailure(email)
    await ageFailures(16)

    await expect(failures.countRecent(email)).resolves.toBe(0)
    await expect(failures.recordFailure(email)).resolves.toBe(1)
  })

  it('still counts failures from 14 minutes ago', async () => {
    await failures.recordFailure(email)
    await ageFailures(14)
    await expect(failures.countRecent(email)).resolves.toBe(1)
  })

  it('clears the count', async () => {
    await failures.recordFailure(email)
    await failures.clear(email)
    await expect(failures.countRecent(email)).resolves.toBe(0)
  })

  it('counts every failure when many arrive at once', async () => {
    await Promise.all(Array.from({ length: 20 }, () => failures.recordFailure(email)))
    await expect(failures.countRecent(email)).resolves.toBe(20)
  })
})
