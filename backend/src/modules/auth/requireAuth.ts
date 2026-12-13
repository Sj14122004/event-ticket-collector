import type { RequestHandler } from 'express'
import { UnauthorizedError } from '../../shared/errors'
import { readSessionToken } from './sessionCookie'
import type { TokenClaims, TokenService } from './tokenService'

/** Rejects requests without a valid session cookie; stores the claims in res.locals.auth. */
export function requireAuth(tokens: TokenService): RequestHandler {
  return (req, res, next) => {
    const token = readSessionToken(req)
    const claims = token ? tokens.verify(token) : null
    if (!claims) {
      next(new UnauthorizedError())
      return
    }
    res.locals.auth = claims satisfies TokenClaims
    next()
  }
}
