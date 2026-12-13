/**
 * Expected, user-facing failures. Each carries the HTTP status and a stable machine-readable
 * code; the error-handling middleware turns them into JSON responses.
 */
export class AppError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: Record<string, unknown>

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message)
    this.name = new.target.name
    this.status = status
    this.code = code
    this.details = details
  }
}

export class EmailTakenError extends AppError {
  constructor() {
    super(409, 'EMAIL_TAKEN', 'An account with this email already exists.')
  }
}

export class InvalidCredentialsError extends AppError {
  constructor(captchaRequired: boolean) {
    super(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.', { captchaRequired })
  }
}

export class CaptchaRequiredError extends AppError {
  constructor() {
    super(403, 'CAPTCHA_REQUIRED', 'Confirm you are not a robot to continue.', { captchaRequired: true })
  }
}

export class InvalidTokenError extends AppError {
  constructor() {
    super(400, 'INVALID_OR_EXPIRED_TOKEN', 'This link is invalid or has expired. Request a new one.')
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Log in to continue.') {
    super(401, 'UNAUTHORIZED', message)
  }
}

export class ValidationError extends AppError {
  constructor(fields: Record<string, string>) {
    super(400, 'VALIDATION_ERROR', 'Some fields need attention.', { fields })
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found.') {
    super(404, 'NOT_FOUND', message)
  }
}

export class GoogleSignInError extends AppError {
  constructor() {
    super(401, 'GOOGLE_SIGN_IN_FAILED', 'Google sign-in did not go through. Try again or use your email.')
  }
}

export class GoogleSignInUnavailableError extends AppError {
  constructor() {
    super(503, 'GOOGLE_SIGN_IN_UNAVAILABLE', 'Google sign-in is not set up yet. Use your email for now.')
  }
}

export class CrossSiteRequestError extends AppError {
  constructor() {
    super(403, 'CROSS_SITE_REQUEST', 'This request came from another website and was blocked.')
  }
}

export class PasskeyAlreadyRegisteredError extends AppError {
  constructor() {
    super(409, 'PASSKEY_ALREADY_REGISTERED', 'This passkey is already saved to an account.')
  }
}

export class PasskeyChallengeExpiredError extends AppError {
  constructor() {
    super(400, 'PASSKEY_CHALLENGE_EXPIRED', 'That passkey request timed out. Try again.')
  }
}

export class PasskeyNotVerifiedError extends AppError {
  constructor() {
    super(400, 'PASSKEY_NOT_VERIFIED', "We couldn't verify that passkey. Try again.")
  }
}

export class PasskeySignInError extends AppError {
  constructor() {
    super(401, 'PASSKEY_SIGN_IN_FAILED', "That passkey didn't work. Try again or use your email.")
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You can’t do that.') {
    super(403, 'FORBIDDEN', message)
  }
}

export class EventCodeTakenError extends AppError {
  constructor() {
    super(409, 'EVENT_CODE_TAKEN', 'Another event already uses that code. Choose a different one.')
  }
}

export class SoldOutError extends AppError {
  constructor() {
    super(409, 'SOLD_OUT', 'There aren’t enough seats left for that many tickets.')
  }
}

export class EventStartedError extends AppError {
  constructor() {
    super(409, 'EVENT_STARTED', 'This event has already started.')
  }
}

export class BookingAlreadyCancelledError extends AppError {
  constructor() {
    super(409, 'ALREADY_CANCELLED', 'This booking is already cancelled.')
  }
}

export class EventHasBookingsError extends AppError {
  constructor() {
    super(409, 'EVENT_HAS_BOOKINGS', 'People have booked this event. It can’t be deleted while their bookings stand.')
  }
}

export class SplitFullError extends AppError {
  constructor() {
    super(409, 'SPLIT_FULL', 'This split already has everyone it needs.')
  }
}

export class SplitExistsError extends AppError {
  constructor() {
    super(409, 'SPLIT_EXISTS', 'You already have an open split for this event.')
  }
}

export class HostCannotLeaveError extends AppError {
  constructor() {
    super(409, 'HOST_CANNOT_LEAVE', 'You started this split. Close it instead of leaving.')
  }
}

export class TooManyRequestsError extends AppError {
  constructor() {
    super(429, 'TOO_MANY_REQUESTS', 'Too many requests. Wait a minute and try again.')
  }
}

export class PaymentRequiredError extends AppError {
  constructor() {
    super(402, 'PAYMENT_REQUIRED', 'Tickets are paid for at checkout.')
  }
}

export class PaymentsOffError extends AppError {
  constructor() {
    super(503, 'PAYMENTS_OFF', 'Card payments aren’t set up on this server.')
  }
}

export class InvalidWebhookError extends AppError {
  constructor() {
    super(400, 'INVALID_WEBHOOK', 'That webhook isn’t signed by Stripe.')
  }
}
