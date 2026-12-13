import { Pool } from 'pg'
import type { Config } from '../config/env'

/**
 * A pooled connection set shared by all requests in one process. Connections are reused instead
 * of opened per request, and every query has a time limit so a slow query cannot pile up requests.
 * Total connections = poolMax × number of worker processes: keep it under PostgreSQL's max_connections.
 */
export function createPool(database: Config['database'], name = database.name): Pool {
  const pool = new Pool({
    host: database.host,
    port: database.port,
    user: database.user,
    password: database.password,
    database: name,
    max: database.poolMax,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
    application_name: 'event-booking-api',
  })
  // An idle connection dropped by the server must not crash the process; the pool replaces it.
  pool.on('error', (error) => console.error('PostgreSQL idle connection error:', error.message))
  return pool
}

export async function checkDatabase(pool: Pool): Promise<boolean> {
  await pool.query('SELECT 1')
  return true
}
