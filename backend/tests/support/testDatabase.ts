import 'dotenv/config'

// Tests never talk to real Stripe, even when backend/.env holds keys for running the app.
delete process.env.STRIPE_SECRET_KEY
delete process.env.STRIPE_WEBHOOK_SECRET
import { Pool } from 'pg'
import { loadConfig } from '../../src/config/env'
import { ensureDatabaseExists } from '../../src/db/ensureDatabase'
import { migrate } from '../../src/db/migrate'

/**
 * Connects to the test database (DB_TEST_NAME) and gives each Jest worker its own freshly
 * migrated schema, so database test files can run in parallel without touching each other.
 */
export async function createTestDatabase() {
  const { database } = loadConfig({ ...process.env, NODE_ENV: 'test' })
  const schema = `test_worker_${process.env.JEST_WORKER_ID ?? '1'}`
  const connection = { host: database.host, port: database.port, user: database.user, password: database.password, database: database.testName }

  await ensureDatabaseExists(database, database.testName)
  const setup = new Pool({ ...connection, max: 1 })
  await setup.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
  await setup.query(`CREATE SCHEMA ${schema}`)
  await setup.end()

  const pool = new Pool({ ...connection, max: 20, options: `-c search_path=${schema}` })
  await migrate(pool)

  return {
    pool,
    reset: () => pool.query('TRUNCATE users, login_failures, one_time_tokens, passkeys, webauthn_challenges, events, bookings, bill_splits, notifications, perk_entries CASCADE'),
    close: () => pool.end(),
  }
}

export type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>
