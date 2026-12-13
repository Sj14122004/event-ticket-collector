import { z } from 'zod'

const number = (fallback: number) => z.coerce.number({ error: 'must be a number' }).int().positive().default(fallback)
/** An optional text setting; left blank (e.g. "GOOGLE_CLIENT_ID=" in .env) it counts as not set. */
const optionalText = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined)

/** A comma-separated list setting, e.g. "https://a.example, https://b.example". */
const splitList = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean)

/** A bare domain such as "localhost" or "encore.example.com": no scheme, port or path. */
const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/

/** WebAuthn only lets a page use passkeys for its own domain or a parent of it. */
function isOriginOnDomain(origin: string, domain: string): boolean {
  let url: URL
  try {
    url = new URL(origin)
  } catch {
    return false
  }
  const isBareOrigin = url.origin === origin && (url.protocol === 'https:' || url.protocol === 'http:')
  return isBareOrigin && (url.hostname === domain || url.hostname.endsWith(`.${domain}`))
}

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
    TURNSTILE_SECRET_KEY: optionalText,
    GOOGLE_CLIENT_ID: optionalText,
    GOOGLE_CLIENT_SECRET: optionalText,
    /** Passkeys: the domain they belong to, the frontend origins allowed to use them, and the name browsers show. */
    RP_ID: z.string().trim().toLowerCase().regex(DOMAIN, 'must be a bare domain such as encore.example.com (no https://, port or path)').default('localhost'),
    RP_ORIGIN: z.string().default('http://localhost:5173'),
    RP_NAME: z.string().trim().min(1, 'must not be blank').default('Encore'),
    /** Email: an SMTP login (a Gmail address and app password by default). Without one, emails go to the log. */
    SMTP_HOST: z.string().trim().default('smtp.gmail.com'),
    SMTP_PORT: number(465),
    SMTP_USER: optionalText,
    SMTP_PASS: z
      .string()
      .optional()
      .transform((value) => value?.replace(/\s+/g, '') || undefined),
    EMAIL_FROM: optionalText,
    /** Comma-separated emails of the accounts that are admins (may add, edit and delete events). */
    ADMIN_EMAILS: z.string().default(''),
    /** Stripe card payments. Without a secret key, tickets are booked without payment. */
    STRIPE_SECRET_KEY: optionalText,
    STRIPE_WEBHOOK_SECRET: optionalText,
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.TURNSTILE_SECRET_KEY, {
    path: ['TURNSTILE_SECRET_KEY'],
    message: 'is required in production (the placeholder human check accepts anyone)',
  })
  .refine((env) => !env.GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_SECRET, {
    path: ['GOOGLE_CLIENT_SECRET'],
    message: 'is required when GOOGLE_CLIENT_ID is set',
  })
  .refine((env) => !env.GOOGLE_CLIENT_SECRET || env.GOOGLE_CLIENT_ID, {
    path: ['GOOGLE_CLIENT_ID'],
    message: 'is required when GOOGLE_CLIENT_SECRET is set',
  })
  .refine((env) => !env.SMTP_USER || env.SMTP_PASS, {
    path: ['SMTP_PASS'],
    message: 'is required when SMTP_USER is set (for Gmail, an app password)',
  })
  .refine((env) => !env.SMTP_PASS || env.SMTP_USER, {
    path: ['SMTP_USER'],
    message: 'is required when SMTP_PASS is set',
  })
  .refine((env) => !env.STRIPE_SECRET_KEY || /^(sk|rk)_(test|live)_/.test(env.STRIPE_SECRET_KEY), {
    path: ['STRIPE_SECRET_KEY'],
    message: 'must be a Stripe secret key (sk_test_… or sk_live_…), not the publishable pk_ key',
  })
  .refine((env) => !env.STRIPE_WEBHOOK_SECRET || env.STRIPE_SECRET_KEY, {
    path: ['STRIPE_SECRET_KEY'],
    message: 'is required when STRIPE_WEBHOOK_SECRET is set',
  })
  .refine((env) => splitList(env.RP_ORIGIN).every((origin) => isOriginOnDomain(origin, env.RP_ID)), {
    path: ['RP_ORIGIN'],
    message: 'must list origins (https://host[:port], no path) on RP_ID or one of its subdomains',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.RP_ID !== 'localhost', {
    path: ['RP_ID'],
    message: "must be your site's domain in production, e.g. encore.example.com",
  })
  .refine((env) => env.NODE_ENV !== 'production' || splitList(env.RP_ORIGIN).every((origin) => origin.startsWith('https://')), {
    path: ['RP_ORIGIN'],
    message: 'must use https:// in production',
  })

function parseTrustProxy(value: string): boolean | number {
  if (value === 'true') return true
  const hops = Number(value)
  return Number.isInteger(hops) && hops > 0 ? hops : false
}

export type Config = ReturnType<typeof loadConfig>

/**
 * FRONTEND_URL (the site's address, e.g. https://encore-web.onrender.com) fills in APP_URL,
 * CORS_ORIGIN, RP_ORIGIN and RP_ID wherever those aren't set themselves.
 */
function withFrontendUrl(env: Record<string, string | undefined>): Record<string, string | undefined> | string {
  const value = env.FRONTEND_URL?.trim()
  if (!value) return env
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return '  - FRONTEND_URL must be a web address such as https://encore.example.com'
  }
  const blank = (key: string) => !env[key]?.trim()
  return {
    ...env,
    APP_URL: blank('APP_URL') ? url.origin : env.APP_URL,
    CORS_ORIGIN: blank('CORS_ORIGIN') ? url.origin : env.CORS_ORIGIN,
    RP_ORIGIN: blank('RP_ORIGIN') ? url.origin : env.RP_ORIGIN,
    RP_ID: blank('RP_ID') ? url.hostname : env.RP_ID,
  }
}

/** Reads and validates settings from environment variables. Throws one error listing every problem. */
export function loadConfig(rawEnv: Record<string, string | undefined> = process.env) {
  const env = withFrontendUrl(rawEnv)
  if (typeof env === 'string') throw new Error(`Invalid configuration:\n${env}`)
  const result = schema.safeParse(env)
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  - ${issue.path.join('.')} ${issue.message}`)
    throw new Error(`Invalid configuration:\n${problems.join('\n')}`)
  }
  const e = result.data

  return {
    env: e.NODE_ENV,
    port: e.PORT,
    corsOrigins: splitList(e.CORS_ORIGIN),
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
    /** The session cookie is HTTPS-only in production. */
    sessionCookie: { secure: e.NODE_ENV === 'production' },
    /** Google sign-in, when both settings are present. */
    google:
      e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET ? { clientId: e.GOOGLE_CLIENT_ID, clientSecret: e.GOOGLE_CLIENT_SECRET } : undefined,
    /** Outgoing email, when an SMTP login is set; otherwise emails are printed to the log. */
    email:
      e.SMTP_USER && e.SMTP_PASS
        ? { host: e.SMTP_HOST, port: e.SMTP_PORT, user: e.SMTP_USER, pass: e.SMTP_PASS, from: e.EMAIL_FROM ?? `Encore <${e.SMTP_USER}>` }
        : undefined,
    /** Stripe Checkout, when a secret key is set. */
    stripe: e.STRIPE_SECRET_KEY ? { secretKey: e.STRIPE_SECRET_KEY, webhookSecret: e.STRIPE_WEBHOOK_SECRET } : undefined,
    /** Accounts with these emails become admins when they sign in. */
    adminEmails: splitList(e.ADMIN_EMAILS).map((email) => email.toLowerCase()),
    /** The passkey relying party (see PasskeyService). */
    relyingParty: { id: e.RP_ID, name: e.RP_NAME, origins: splitList(e.RP_ORIGIN) },
  }
}
