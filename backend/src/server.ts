/**
 * Process entry point.
 *
 * With WEB_CONCURRENCY > 1 the primary process forks that many workers, which share the port, so
 * the API uses every CPU core; a crashed worker is replaced. Each worker has its own connection
 * pool. On SIGTERM/SIGINT the server stops accepting connections, finishes in-flight requests,
 * then closes the pool.
 */
import 'dotenv/config'
import cluster from 'node:cluster'
import { availableParallelism } from 'node:os'
import { loadConfig, type Config } from './config/env'
import { buildApplication } from './container'
import { ensureDatabaseExists } from './db/ensureDatabase'
import { migrate } from './db/migrate'
import { createPool } from './db/pool'

// Password hashing runs on libuv's thread pool (4 threads by default); size it to the CPU.
process.env.UV_THREADPOOL_SIZE ??= String(Math.max(4, availableParallelism()))

const SHUTDOWN_GRACE_MS = 10_000

async function prepareDatabase(config: Config) {
  if (config.env === 'development') await ensureDatabaseExists(config.database, config.database.name)
  const pool = createPool(config.database)
  try {
    const applied = await migrate(pool)
    if (applied.length) console.info(`Applied migrations: ${applied.join(', ')}`)
  } finally {
    await pool.end()
  }
}

function startPrimary(config: Config) {
  let shuttingDown = false
  for (let i = 0; i < config.webConcurrency; i++) cluster.fork()

  cluster.on('exit', (worker, code) => {
    if (shuttingDown) return
    console.error(`Worker ${worker.process.pid} exited (code ${code}); starting a replacement.`)
    cluster.fork()
  })

  const stop = () => {
    shuttingDown = true
    for (const worker of Object.values(cluster.workers ?? {})) worker?.process.kill('SIGTERM')
  }
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
  console.info(`Primary ${process.pid} started ${config.webConcurrency} workers on port ${config.port}`)
}

function startWorker(config: Config) {
  const pool = createPool(config.database)
  const server = buildApplication({ config, pool }).listen(config.port, () => {
    if (!cluster.isWorker) console.info(`API listening on http://localhost:${config.port}`)
  })
  // Longer than typical load-balancer idle timeouts, so reused connections are not cut mid-request.
  server.keepAliveTimeout = 65_000
  server.headersTimeout = 66_000

  const shutDown = () => {
    server.close(() => {
      pool.end().finally(() => process.exit(0))
    })
    setTimeout(() => process.exit(1), SHUTDOWN_GRACE_MS).unref()
  }
  process.on('SIGTERM', shutDown)
  process.on('SIGINT', shutDown)
}

async function main() {
  const config = loadConfig()
  if (cluster.isPrimary) await prepareDatabase(config)

  if (cluster.isPrimary && config.webConcurrency > 1) startPrimary(config)
  else startWorker(config)
}

main().catch((error) => {
  console.error('Failed to start:', error instanceof Error ? error.message : error)
  process.exit(1)
})
