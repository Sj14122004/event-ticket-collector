import type { CookieOptions, Request, Response } from 'express'
import { REMEMBERED_LIFETIME_SECONDS } from './tokenService'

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

/** A remembered session survives browser restarts for 30 days; any other ends when the browser closes. */
export function setSessionCookie(res: Response, token: string, remember: boolean, settings: SessionCookieSettings) {
  res.cookie(SESSION_COOKIE, token, remember ? { ...cookieOptions(settings), maxAge: REMEMBERED_LIFETIME_SECONDS * 1000 } : cookieOptions(settings))
}

export function clearSessionCookie(res: Response, settings: SessionCookieSettings) {
  res.clearCookie(SESSION_COOKIE, cookieOptions(settings))
}

export function readSessionToken(req: Request): string | undefined {
  const value: unknown = req.cookies?.[SESSION_COOKIE]
  return typeof value === 'string' && value ? value : undefined
}
