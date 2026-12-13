import type { RequestHandler } from 'express'
import { CrossSiteRequestError } from '../errors'

const READ_ONLY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Refuses requests that change something when the browser says they come from another website.
 * A second guard against cross-site request forgery, on top of the SameSite=Lax session cookie.
 * Requests without an Origin header (same-origin GETs, server-to-server calls) are let through.
 */
export function rejectCrossSiteWrites(allowedOrigins: string[]): RequestHandler {
  return (req, _res, next) => {
    const origin = req.headers.origin
    if (READ_ONLY_METHODS.has(req.method) || !origin || allowedOrigins.includes(origin)) next()
    else next(new CrossSiteRequestError())
  }
}
