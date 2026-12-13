import type { RequestHandler } from 'express'
import { UnauthorizedError } from '../../shared/errors'
import type { TokenClaims, TokenService } from './tokenService'

/** Rejects requests without a valid `Authorization: Bearer <token>` header; stores the claims in res.locals.auth. */
export function requireAuth(tokens: TokenService): RequestHandler {
  return (req, res, next) => {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ')
    const claims = scheme === 'Bearer' && token ? tokens.verify(token) : null
    if (!claims) {
      next(new UnauthorizedError())
      return
    }
    res.locals.auth = claims satisfies TokenClaims
    next()
  }
}
