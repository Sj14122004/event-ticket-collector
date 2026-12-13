/** `npm run db:migrate`: creates the database if needed and applies pending migrations. */
import 'dotenv/config'
import { loadConfig } from '../config/env'
import { ensureDatabaseExists } from './ensureDatabase'
import { migrate } from './migrate'
import { createPool } from './pool'

async function main() {
  const { database } = loadConfig()
  await ensureDatabaseExists(database, database.name)
  const pool = createPool(database)
  try {
    const applied = await migrate(pool)
    console.info(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date.')
  } finally {
    await pool.end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
