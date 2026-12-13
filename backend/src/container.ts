import { OAuth2Client } from 'google-auth-library'
import type { Pool } from 'pg'
import { createApp } from './app'
import type { Config } from './config/env'
import { checkDatabase } from './db/pool'
import { AuthService } from './modules/auth/authService'
import { PlaceholderCaptchaVerifier, TurnstileCaptchaVerifier, type CaptchaVerifier } from './modules/auth/captchaVerifier'
import { ConsoleEmailSender, type EmailSender } from './modules/auth/emailSender'
import { GoogleOAuthSignIn, UnconfiguredGoogleSignIn, type GoogleSignIn } from './modules/auth/googleSignIn'
import { ScryptPasswordHasher } from './modules/auth/passwordHasher'
import { PgLoginFailureRepository } from './modules/auth/postgres/pgLoginFailureRepository'
import { PgOneTimeTokenRepository } from './modules/auth/postgres/pgOneTimeTokenRepository'
import { PgUserRepository } from './modules/auth/postgres/pgUserRepository'
import { JwtTokenService } from './modules/auth/tokenService'

export interface ApplicationDependencies {
  config: Config
  pool: Pool
  /** Defaults to printing emails to the log. */
  emails?: EmailSender
}

/** Composition root: the one place that picks concrete implementations and wires them together. */
export function buildApplication({ config, pool, emails }: ApplicationDependencies) {
  const tokens = new JwtTokenService(config.jwtSecret)
  const captcha: CaptchaVerifier = config.turnstileSecretKey
    ? new TurnstileCaptchaVerifier(config.turnstileSecretKey)
    : new PlaceholderCaptchaVerifier()

  const google: GoogleSignIn = config.google
    ? new GoogleOAuthSignIn(
        config.google.clientId,
        // "postmessage" is the redirect URI Google expects for codes from its popup.
        new OAuth2Client({ ...config.google, redirectUri: 'postmessage', transporterOptions: { timeout: 10_000 } }),
      )
    : new UnconfiguredGoogleSignIn()

  const authService = new AuthService({
    users: new PgUserRepository(pool),
    loginFailures: new PgLoginFailureRepository(pool),
    oneTimeTokens: new PgOneTimeTokenRepository(pool),
    hasher: new ScryptPasswordHasher(),
    tokens,
    captcha,
    emails: emails ?? new ConsoleEmailSender(),
    google,
    appUrl: config.appUrl,
  })

  return createApp({
    authService,
    tokens,
    corsOrigin: config.corsOrigins,
    rateLimits: config.rateLimits,
    trustProxy: config.trustProxy,
    checkDatabase: () => checkDatabase(pool),
    sessionCookie: config.sessionCookie,
  })
}
