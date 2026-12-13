import type { Pool } from 'pg'
import { migrations as allMigrations, type Migration } from './migrations'

/** Arbitrary constant identifying this app's migration lock. */
const MIGRATION_LOCK_ID = 727_001

/**
 * Applies pending migrations, each in its own transaction, and returns the names applied.
 * A PostgreSQL advisory lock makes concurrent runs (e.g. several workers starting at once) wait
 * their turn instead of applying the same migration twice.
 */
export async function migrate(pool: Pool, migrations: Migration[] = allMigrations): Promise<string[]> {
  const client = await pool.connect()
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID])
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `)
    const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations')
    const done = new Set(rows.map((row) => row.name))

    const applied: string[] = []
    for (const migration of migrations) {
      if (done.has(migration.name)) continue
      try {
        await client.query('BEGIN')
        await client.query(migration.sql)
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [migration.name])
        await client.query('COMMIT')
      } catch (error) {
        await client.query('ROLLBACK')
        throw new Error(`Migration ${migration.name} failed: ${(error as Error).message}`, { cause: error })
      }
      applied.push(migration.name)
    }
    return applied
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]).catch(() => undefined)
    client.release()
  }
}
