import type { CookieOptions, Request, Response } from 'express'
import { PASSKEY_CHALLENGE_LIFETIME_MINUTES } from './passkeyService'
import { SESSION_LENGTH_SECONDS, type SessionLength } from './tokenService'

/**
 * The login session lives in an HttpOnly cookie: the browser sends it automatically and page
 * scripts can never read it, so a cross-site scripting bug cannot steal it. SameSite=Lax keeps
 * other websites from sending it with their POST requests.
 */
export const SESSION_COOKIE = 'encore_session'

export interface SessionCookieSettings {
  /** Only send the cookie over HTTPS (true in production). */
  secure: boolean
}

const cookieOptions = ({ secure }: SessionCookieSettings): CookieOptions => ({ httpOnly: true, secure, sameSite: 'lax', path: '/' })

/** A "browser" session ends when the browser closes; a week or month one survives restarts until it expires. */
export function setSessionCookie(res: Response, token: string, length: SessionLength, settings: SessionCookieSettings) {
  res.cookie(
    SESSION_COOKIE,
    token,
    length === 'browser' ? cookieOptions(settings) : { ...cookieOptions(settings), maxAge: SESSION_LENGTH_SECONDS[length] * 1000 },
  )
}

export function clearSessionCookie(res: Response, settings: SessionCookieSettings) {
  res.clearCookie(SESSION_COOKIE, cookieOptions(settings))
}

export function readSessionToken(req: Request): string | undefined {
  const value: unknown = req.cookies?.[SESSION_COOKIE]
  return typeof value === 'string' && value ? value : undefined
}

/**
 * Between a passkey's "options" and "verify" requests, the challenge id waits in its own cookie:
 * HttpOnly, sent only to the passkey routes, and gone once the challenge expires.
 */
export const CHALLENGE_COOKIE = 'encore_webauthn'
const CHALLENGE_COOKIE_PATH = '/api/auth/passkeys'

const challengeCookieOptions = ({ secure }: SessionCookieSettings): CookieOptions => ({
  httpOnly: true,
  secure,
  sameSite: 'strict',
  path: CHALLENGE_COOKIE_PATH,
})

export function setChallengeCookie(res: Response, challengeId: string, settings: SessionCookieSettings) {
  res.cookie(CHALLENGE_COOKIE, challengeId, { ...challengeCookieOptions(settings), maxAge: PASSKEY_CHALLENGE_LIFETIME_MINUTES * 60_000 })
}

export function clearChallengeCookie(res: Response, settings: SessionCookieSettings) {
  res.clearCookie(CHALLENGE_COOKIE, challengeCookieOptions(settings))
}

/** The challenge id, or "" when there is none (which never matches a stored challenge). */
export function readChallengeId(req: Request): string {
  const value: unknown = req.cookies?.[CHALLENGE_COOKIE]
  return typeof value === 'string' ? value : ''
}
