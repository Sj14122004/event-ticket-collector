/**
 * Mock authentication service — the only file the UI talks to for auth.
 *
 * Every function fakes a network call with a short delay so the UI can show its
 * loading states. When the real backend is ready, replace the function bodies with
 * API calls (e.g. POST /api/auth/login); keep the signatures and the UI keeps working.
 *
 * Demo account that already exists: demo@encore.example / Encore@123
 */

export interface AuthUser {
  name: string
  email: string
}

export interface SignUpDetails {
  name: string
  email: string
  password: string
}

export type AuthErrorCode = 'WRONG_PASSWORD' | 'EMAIL_TAKEN'

/** A known, user-facing auth failure (as opposed to an unexpected crash). */
export class AuthError extends Error {
  readonly code: AuthErrorCode

  constructor(code: AuthErrorCode, message: string) {
    super(message)
    this.name = 'AuthError'
    this.code = code
  }
}

const FAKE_DELAY_MS = 900

const wait = (ms = FAKE_DELAY_MS) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const normaliseEmail = (email: string) => email.trim().toLowerCase()

/** Stand-in for the users table. Lives in memory, so it resets on page reload. */
const accounts = new Map<string, { name: string; password: string }>([
  ['demo@encore.example', { name: 'Demo User', password: 'Encore@123' }],
])

/** Identifier-first step: does this email already have an account? */
export async function checkEmailExists(email: string): Promise<boolean> {
  await wait(700)
  return accounts.has(normaliseEmail(email))
}

export async function logIn(email: string, password: string, _rememberMe: boolean): Promise<AuthUser> {
  await wait()
  const account = accounts.get(normaliseEmail(email))
  if (!account || account.password !== password) {
    throw new AuthError('WRONG_PASSWORD', 'That password is not right.')
  }
  return { name: account.name, email: normaliseEmail(email) }
}

export async function signUp({ name, email, password }: SignUpDetails): Promise<AuthUser> {
  await wait(1100)
  const key = normaliseEmail(email)
  if (accounts.has(key)) {
    throw new AuthError('EMAIL_TAKEN', 'An account with this email already exists.')
  }
  accounts.set(key, { name: name.trim(), password })
  return { name: name.trim(), email: key }
}

export async function continueWithGoogle(): Promise<AuthUser> {
  await wait(1200)
  return { name: 'Google User', email: 'google.user@example.com' }
}

export async function continueWithApple(): Promise<AuthUser> {
  await wait(1200)
  return { name: 'Apple User', email: 'apple.user@example.com' }
}

export async function signInWithPasskey(): Promise<AuthUser> {
  await wait(1000)
  return { name: 'Passkey User', email: 'passkey.user@example.com' }
}

export async function sendMagicLink(_email: string): Promise<void> {
  await wait()
}

export async function sendPasswordReset(_email: string): Promise<void> {
  await wait()
}
