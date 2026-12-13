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
