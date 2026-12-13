import { migrate } from '../../src/db/migrate'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

describe('migrate', () => {
  let db: TestDatabase
  beforeAll(async () => {
    db = await createTestDatabase()
  })
  afterAll(() => db.close())

  it('creates the auth tables', async () => {
    const { rows } = await db.pool.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() ORDER BY table_name`,
    )
    expect(rows.map((row) => row.table_name)).toEqual(expect.arrayContaining(['login_failures', 'one_time_tokens', 'users']))
  })

  it('does nothing when every migration has already run', async () => {
    await expect(migrate(db.pool)).resolves.toEqual([])
  })

  it('is safe when several servers start and migrate at the same moment', async () => {
    await expect(Promise.all([migrate(db.pool), migrate(db.pool), migrate(db.pool)])).resolves.toEqual([[], [], []])
  })
})
