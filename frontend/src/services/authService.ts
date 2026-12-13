/**
 * Auth service: the only file the UI talks to for login and sign-up.
 *
 * Every call goes to the backend (/api/auth). In development Vite proxies /api to the backend
 * (see vite.config.ts); set VITE_API_URL to call another host. Google sign-in also needs
 * VITE_GOOGLE_CLIENT_ID. Apple and Passkey sign-in are not built yet.
 */
import { GooglePopupClosedError, requestGoogleCode } from './googleIdentity'

export { isGoogleSignInConfigured, preloadGoogleSignIn } from './googleIdentity'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: 'user' | 'admin'
}

export interface SignUpDetails {
  name: string
  email: string
  password: string
}

export type AuthErrorCode =
  | 'WRONG_PASSWORD'
  | 'EMAIL_TAKEN'
  | 'CAPTCHA_REQUIRED'
  | 'VALIDATION'
  | 'RATE_LIMITED'
  | 'NETWORK'
  | 'UNKNOWN'

/** A known, user-facing auth failure. `message` is safe to show as-is. */
export class AuthError extends Error {
  readonly code: AuthErrorCode
  /** True when the next login must include the "I am not a robot" check. */
  readonly captchaRequired: boolean
  /** Per-field messages for validation errors, keyed by field name. */
  readonly fields: Record<string, string>

  constructor(code: AuthErrorCode, message: string, options: { captchaRequired?: boolean; fields?: Record<string, string> } = {}) {
    super(message)
    this.name = 'AuthError'
    this.code = code
    this.captchaRequired = options.captchaRequired ?? false
    this.fields = options.fields ?? {}
  }
}

/** Token sent when the placeholder "I am not a robot" box is ticked. Must match the backend. */
export const PLACEHOLDER_CAPTCHA_TOKEN = 'placeholder-human-check-passed'

const API_BASE = `${import.meta.env.VITE_API_URL ?? ''}/api/auth`
const SESSION_KEY = 'encore.session'

/** Backend error codes mapped to the codes the UI understands. */
const ERROR_CODES: Record<string, AuthErrorCode> = {
  INVALID_CREDENTIALS: 'WRONG_PASSWORD',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  CAPTCHA_REQUIRED: 'CAPTCHA_REQUIRED',
  VALIDATION_ERROR: 'VALIDATION',
  TOO_MANY_REQUESTS: 'RATE_LIMITED',
}

interface ApiErrorBody {
  error?: { code?: string; message?: string; captchaRequired?: boolean; fields?: Record<string, string> }
}

async function request<T>(path: string, body: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new AuthError('NETWORK', 'We can’t reach Encore right now. Check your connection and try again.')
  }

  if (response.ok) return (response.status === 204 ? undefined : await response.json()) as T

  const { error } = (await response.json().catch(() => ({}))) as ApiErrorBody
  throw new AuthError(ERROR_CODES[error?.code ?? ''] ?? 'UNKNOWN', error?.message ?? 'Something went wrong. Try again.', {
    captchaRequired: error?.captchaRequired,
    fields: error?.fields,
  })
}

interface Session {
  token: string
  user: AuthUser
}

/** Keeps the login token: across browser restarts with "remember me", otherwise for this tab session only. */
function saveSession(session: Session, rememberMe: boolean) {
  const value = JSON.stringify(session)
  clearSession()
  ;(rememberMe ? localStorage : sessionStorage).setItem(SESSION_KEY, value)
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(SESSION_KEY)
}

/**
 * True when the token's expiry time has passed or cannot be read. This only decides what the
 * app shows; the API still checks the signature and expiry of every token it receives.
 */
function isExpired(token: string): boolean {
  const payload = token.split('.')[1]
  if (!payload) return true
  try {
    const { exp } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: unknown }
    return typeof exp !== 'number' || exp * 1000 <= Date.now()
  } catch {
    return true
  }
}

/** The current login token and user, or null when nobody is logged in or the login has expired. */
export function getSession(): Session | null {
  const value = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY)
  if (!value) return null
  try {
    const session = JSON.parse(value) as Partial<Session>
    if (typeof session.token === 'string' && session.user && !isExpired(session.token)) return session as Session
  } catch {
    // Unreadable data counts as logged out.
  }
  clearSession() // expired or damaged: remove it so it is not read again
  return null
}

/** Identifier-first step: does this email already have an account? */
export async function checkEmailExists(email: string): Promise<boolean> {
  const { exists } = await request<{ exists: boolean }>('/check-email', { email })
  return exists
}

export async function logIn(email: string, password: string, rememberMe: boolean, captchaToken?: string): Promise<AuthUser> {
  const session = await request<Session>('/login', { email, password, rememberMe, captchaToken })
  saveSession(session, rememberMe)
  return session.user
}

export async function signUp(details: SignUpDetails): Promise<AuthUser> {
  const session = await request<Session>('/register', details)
  saveSession(session, false)
  return session.user
}

export async function sendMagicLink(email: string): Promise<void> {
  await request('/magic-link', { email })
}

export async function sendPasswordReset(email: string): Promise<void> {
  await request('/forgot-password', { email })
}

/**
 * Google sign-in: opens Google's popup, then the backend swaps the popup's one-time code for the
 * user's Google profile and logs them in, creating the account the first time. The login is
 * remembered. Call it straight from a click so the popup can open. Resolves with null when the
 * person closes the popup.
 */
export async function continueWithGoogle(): Promise<{ user: AuthUser; isNewAccount: boolean } | null> {
  let code: string
  try {
    code = await requestGoogleCode()
  } catch (error) {
    if (error instanceof GooglePopupClosedError) return null
    throw new AuthError('UNKNOWN', error instanceof Error ? error.message : 'Google sign-in did not go through. Try again.')
  }
  const { token, user, isNewAccount } = await request<Session & { isNewAccount: boolean }>('/google', { code, rememberMe: true })
  saveSession({ token, user }, true)
  return { user, isNewAccount }
}
