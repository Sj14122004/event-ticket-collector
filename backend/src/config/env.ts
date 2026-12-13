import { z } from 'zod'

const number = (fallback: number) => z.coerce.number({ error: 'must be a number' }).int().positive().default(fallback)

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: number(4000),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    APP_URL: z.url().default('http://localhost:5173'),

    DB_HOST: z.string().default('localhost'),
    DB_PORT: number(5432),
    DB_USER: z.string().default('postgres'),
    DB_PASSWORD: z.string().default(''),
    DB_NAME: z.string().default('event_booking'),
    DB_TEST_NAME: z.string().default('event_booking_test'),
    DB_POOL_MAX: number(20),

    JWT_SECRET: z.string({ error: 'is required' }).min(32, 'must be at least 32 characters'),
    WEB_CONCURRENCY: number(1),
    /** "false", "true" or a number of proxy hops in front of the API. */
    TRUST_PROXY: z.string().default('false'),
    RATE_LIMIT_WINDOW_MS: number(60_000),
    RATE_LIMIT_AUTH: number(20),
    RATE_LIMIT_API: number(600),
    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.TURNSTILE_SECRET_KEY, {
    path: ['TURNSTILE_SECRET_KEY'],
    message: 'is required in production (the placeholder human check accepts anyone)',
  })

function parseTrustProxy(value: string): boolean | number {
  if (value === 'true') return true
  const hops = Number(value)
  return Number.isInteger(hops) && hops > 0 ? hops : false
}

export type Config = ReturnType<typeof loadConfig>

/** Reads and validates settings from environment variables. Throws one error listing every problem. */
export function loadConfig(env: Record<string, string | undefined> = process.env) {
  const result = schema.safeParse(env)
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  - ${issue.path.join('.')} ${issue.message}`)
    throw new Error(`Invalid configuration:\n${problems.join('\n')}`)
  }
  const e = result.data

  return {
    env: e.NODE_ENV,
    port: e.PORT,
    corsOrigins: e.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean),
    appUrl: e.APP_URL,
    database: {
      host: e.DB_HOST,
      port: e.DB_PORT,
      user: e.DB_USER,
      password: e.DB_PASSWORD,
      name: e.DB_NAME,
      testName: e.DB_TEST_NAME,
      poolMax: e.DB_POOL_MAX,
    },
    jwtSecret: e.JWT_SECRET,
    webConcurrency: e.WEB_CONCURRENCY,
    trustProxy: parseTrustProxy(e.TRUST_PROXY),
    rateLimits: { windowMs: e.RATE_LIMIT_WINDOW_MS, authRequests: e.RATE_LIMIT_AUTH, apiRequests: e.RATE_LIMIT_API },
    turnstileSecretKey: e.TURNSTILE_SECRET_KEY,
  }
}
