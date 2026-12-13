import { Client } from 'pg'
import type { Config } from '../config/env'

/** PostgreSQL error codes for "already exists" when two processes create the database at once. */
const ALREADY_EXISTS = new Set(['42P04', '23505'])

/** Creates the named database if it does not exist yet (connecting through the default "postgres" database). */
export async function ensureDatabaseExists(database: Config['database'], name: string): Promise<void> {
  const client = new Client({ host: database.host, port: database.port, user: database.user, password: database.password, database: 'postgres' })
  await client.connect()
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])
    if (rowCount) return
    // Identifiers cannot be bound as parameters; quote it safely instead.
    await client.query(`CREATE DATABASE "${name.replaceAll('"', '""')}"`).catch((error: { code?: string }) => {
      if (!ALREADY_EXISTS.has(error.code ?? '')) throw error
    })
  } finally {
    await client.end()
  }
}
