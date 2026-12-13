/**
 * Auth service: the only file the UI talks to for login and sign-up.
 *
 * Every call goes to the backend (/api/auth). In development Vite proxies /api to the backend
 * (see vite.config.ts); set VITE_API_URL to call another host. Google sign-in also needs
 * VITE_GOOGLE_CLIENT_ID. Passkeys use WebAuthn through @simplewebauthn/browser. Apple sign-in is
 * not built yet.
 */
import { browserSupportsWebAuthn, startAuthentication, startRegistration, WebAuthnError } from '@simplewebauthn/browser'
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
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'PASSKEY'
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

/** Backend error codes mapped to the codes the UI understands. */
const ERROR_CODES: Record<string, AuthErrorCode> = {
  INVALID_CREDENTIALS: 'WRONG_PASSWORD',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  CAPTCHA_REQUIRED: 'CAPTCHA_REQUIRED',
  VALIDATION_ERROR: 'VALIDATION',
  TOO_MANY_REQUESTS: 'RATE_LIMITED',
  UNAUTHORIZED: 'UNAUTHORIZED',
  NOT_FOUND: 'NOT_FOUND',
  PASSKEY_SIGN_IN_FAILED: 'PASSKEY',
  PASSKEY_NOT_VERIFIED: 'PASSKEY',
  PASSKEY_CHALLENGE_EXPIRED: 'PASSKEY',
  PASSKEY_ALREADY_REGISTERED: 'PASSKEY',
}

interface ApiErrorBody {
  error?: { code?: string; message?: string; captchaRequired?: boolean; fields?: Record<string, string> }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE'
  body?: unknown
}

/**
 * Calls the API. The login session is an HttpOnly cookie the browser sends by itself
 * (credentials: 'include'); page scripts never see the token.
 */
async function request<T>(path: string, { method = 'POST', body }: RequestOptions = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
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

/** The logged-in user, or null when nobody is logged in (or the session has expired). */
export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const { user } = await request<{ user: AuthUser | null }>('/session', { method: 'GET' })
    return user
  } catch (error) {
    if (error instanceof AuthError && error.code === 'UNAUTHORIZED') return null
    throw error
  }
}

/** Identifier-first step: does this email already have an account? */
export async function checkEmailExists(email: string): Promise<boolean> {
  const { exists } = await request<{ exists: boolean }>('/check-email', { body: { email } })
  return exists
}

export async function logIn(email: string, password: string, rememberMe: boolean, captchaToken?: string): Promise<AuthUser> {
  const { user } = await request<{ user: AuthUser }>('/login', { body: { email, password, rememberMe, captchaToken } })
  return user
}

export async function signUp(details: SignUpDetails): Promise<AuthUser> {
  const { user } = await request<{ user: AuthUser }>('/register', { body: details })
  return user
}

export async function sendMagicLink(email: string): Promise<void> {
  await request('/magic-link', { body: { email } })
}

export async function sendPasswordReset(email: string): Promise<void> {
  await request('/forgot-password', { body: { email } })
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
  return request<{ user: AuthUser; isNewAccount: boolean }>('/google', { body: { code, rememberMe: true } })
}

/** A passkey saved to the account, as the account page lists it. Dates are ISO strings. */
export interface SavedPasskey {
  id: string
  name: string
  createdAt: string
  lastUsedAt: string | null
  /** Saved to a password manager that syncs it between devices. */
  synced: boolean
}

/** True when this browser can create and use passkeys. */
export const isPasskeySupported = () => browserSupportsWebAuthn()

/** The person closed the passkey prompt or let it time out (browsers report both the same way). */
const isCancelled = (error: unknown) =>
  error instanceof Error && (error.name === 'NotAllowedError' || (error.cause instanceof Error && error.cause.name === 'NotAllowedError'))

/** A short name for this device, e.g. "Chrome on Windows", to tell passkeys apart. */
export function describeThisDevice(): string {
  const agent = navigator.userAgent
  const browser = /Edg\//.test(agent)
    ? 'Edge'
    : /Firefox\//.test(agent)
      ? 'Firefox'
      : /Chrome\//.test(agent)
        ? 'Chrome'
        : /Safari\//.test(agent)
          ? 'Safari'
          : 'Browser'
  const system = /iPhone/.test(agent)
    ? 'iPhone'
    : /iPad/.test(agent)
      ? 'iPad'
      : /Android/.test(agent)
        ? 'Android'
        : /Mac OS X/.test(agent)
          ? 'Mac'
          : /Windows/.test(agent)
            ? 'Windows'
            : /CrOS/.test(agent)
              ? 'ChromeOS'
              : /Linux/.test(agent)
                ? 'Linux'
                : ''
  return system ? `${browser} on ${system}` : browser
}

/**
 * Logs in with a passkey: the browser shows the passkeys it holds for this site, the person
 * confirms with their fingerprint, face or screen lock, and the backend checks the signature.
 * The login is remembered. Resolves with null when the person cancels.
 */
export async function signInWithPasskey(): Promise<AuthUser | null> {
  const { options } = await request<{ options: Parameters<typeof startAuthentication>[0]['optionsJSON'] }>('/passkeys/login/options')
  let response
  try {
    response = await startAuthentication({ optionsJSON: options })
  } catch (error) {
    if (isCancelled(error)) return null
    throw new AuthError('PASSKEY', 'This device couldn’t use a passkey. Try again or use your email.')
  }
  const { user } = await request<{ user: AuthUser }>('/passkeys/login/verify', { body: { response } })
  return user
}

/**
 * Saves a new passkey to the logged-in account. Resolves with null when the person cancels.
 */
export async function createPasskey(name = describeThisDevice()): Promise<SavedPasskey | null> {
  const { options } = await request<{ options: Parameters<typeof startRegistration>[0]['optionsJSON'] }>('/passkeys/register/options')
  let response
  try {
    response = await startRegistration({ optionsJSON: options })
  } catch (error) {
    if (error instanceof WebAuthnError && error.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
      throw new AuthError('PASSKEY', 'This device already has a passkey for your account.')
    }
    if (isCancelled(error)) return null
    throw new AuthError('PASSKEY', 'This device couldn’t create a passkey. Try again, or try another device.')
  }
  const { passkey } = await request<{ passkey: SavedPasskey }>('/passkeys/register/verify', { body: { response, name } })
  return passkey
}

export async function listPasskeys(): Promise<SavedPasskey[]> {
  const { passkeys } = await request<{ passkeys: SavedPasskey[] }>('/passkeys', { method: 'GET' })
  return passkeys
}

export async function removePasskey(id: string): Promise<void> {
  await request(`/passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
