import { ClubService } from './modules/clubs/clubService'
import { PgClubRepository } from './modules/clubs/pgClubRepository'
import { PgReviewRepository } from './modules/reviews/pgReviewRepository'
import { ReviewService } from './modules/reviews/reviewService'
import { OAuth2Client } from 'google-auth-library'
import type { Pool } from 'pg'
import { createApp } from './app'
import type { Config } from './config/env'
import { checkDatabase } from './db/pool'
import { AuthService } from './modules/auth/authService'
import { PlaceholderCaptchaVerifier, TurnstileCaptchaVerifier, type CaptchaVerifier } from './modules/auth/captchaVerifier'
import { ConsoleEmailSender, SmtpEmailSender, type EmailSender } from './modules/auth/emailSender'
import type { PaymentGateway } from './modules/payments/paymentGateway'
import { StripePaymentGateway } from './modules/payments/stripePaymentGateway'
import { GoogleOAuthSignIn, UnconfiguredGoogleSignIn, type GoogleSignIn } from './modules/auth/googleSignIn'
import { PasskeyService } from './modules/auth/passkeyService'
import { ScryptPasswordHasher } from './modules/auth/passwordHasher'
import { PgLoginFailureRepository } from './modules/auth/postgres/pgLoginFailureRepository'
import { PgOneTimeTokenRepository } from './modules/auth/postgres/pgOneTimeTokenRepository'
import { PgPasskeyRepository } from './modules/auth/postgres/pgPasskeyRepository'
import { PgUserRepository } from './modules/auth/postgres/pgUserRepository'
import { PgWebAuthnChallengeRepository } from './modules/auth/postgres/pgWebAuthnChallengeRepository'
import { JwtTokenService } from './modules/auth/tokenService'
import { AssistantService } from './modules/assistant/assistantService'
import { BookingService } from './modules/bookings/bookingService'
import { PgBookingRepository } from './modules/bookings/pgBookingRepository'
import { InsightsService } from './modules/insights/insightsService'
import { PgNotificationRepository } from './modules/notifications/pgNotificationRepository'
import { SettingsService } from './modules/settings/settingsService'
import { PgSplitRepository } from './modules/splits/pgSplitRepository'
import { SplitService } from './modules/splits/splitService'
import { EventService } from './modules/events/eventService'
import { PgEventRepository } from './modules/events/pgEventRepository'
import { PgVenueRepository } from './modules/events/pgVenueRepository'

export interface ApplicationDependencies {
  config: Config
  pool: Pool
  /** Defaults to SMTP when configured, otherwise printing emails to the log. */
  emails?: EmailSender
  /** Defaults to Stripe when a secret key is configured, otherwise no payments. */
  payments?: PaymentGateway
}

/** Composition root: the one place that picks concrete implementations and wires them together. */
export function buildApplication({ config, pool, emails, payments }: ApplicationDependencies) {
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

  const users = new PgUserRepository(pool)
  const emailSender = emails ?? (config.email ? SmtpEmailSender.connect(config.email) : new ConsoleEmailSender())
  const hasher = new ScryptPasswordHasher()
  const authService = new AuthService({
    users,
    loginFailures: new PgLoginFailureRepository(pool),
    oneTimeTokens: new PgOneTimeTokenRepository(pool),
    hasher,
    tokens,
    captcha,
    emails: emailSender,
    google,
    appUrl: config.appUrl,
    adminEmails: config.adminEmails,
  })

  const passkeyService = new PasskeyService({
    users,
    passkeys: new PgPasskeyRepository(pool),
    challenges: new PgWebAuthnChallengeRepository(pool),
    tokens,
    relyingParty: config.relyingParty,
    adminEmails: config.adminEmails,
  })

  const notifications = new PgNotificationRepository(pool)
  const venues = new PgVenueRepository(pool)
  const eventService = new EventService({ events: new PgEventRepository(pool), venues })
  const settingsService = new SettingsService({ pool, users, venues, hasher, notifier: notifications })

  const insightsService = new InsightsService({ pool })
  const bookingService = new BookingService({
    bookings: new PgBookingRepository(pool),
    notifier: notifications,
    payments: payments ?? (config.stripe ? StripePaymentGateway.connect(config.stripe) : undefined),
    appUrl: config.appUrl,
    emails: emailSender,
    contactOf: async (userId) => {
      const user = await users.findById(userId)
      return user ? { name: user.name, email: user.email } : undefined
    },
  })
  const assistantService = new AssistantService({
    sources: {
      searchEvents: (viewer, filters) => eventService.search(viewer, filters),
      myBookings: (viewer) => bookingService.listMine(viewer),
      rewards: (userId) => insightsService.rewards(userId),
      cities: () => eventService.cities(),
    },
  })

  return createApp({
    authService,
    passkeyService,
    eventService,
    settingsService,
    notifications,
    insightsService,
    assistantService,
    clubService: new ClubService({ clubs: new PgClubRepository(pool), events: eventService }),
    reviewService: new ReviewService({ reviews: new PgReviewRepository(pool) }),
    splitService: new SplitService({ splits: new PgSplitRepository(pool), notifier: notifications }),
    bookingService,
    tokens,
    corsOrigin: config.corsOrigins,
    rateLimits: config.rateLimits,
    trustProxy: config.trustProxy,
    checkDatabase: () => checkDatabase(pool),
    sessionCookie: config.sessionCookie,
  })
}
