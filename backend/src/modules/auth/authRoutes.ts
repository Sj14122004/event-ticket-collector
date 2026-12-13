import { Router, type RequestHandler, type Response } from 'express'
import { parseInput } from '../../shared/http/validate'
import type { AuthResult, AuthService } from './authService'
import { emailOnlySchema, googleSchema, loginSchema, registerSchema, resetPasswordSchema, tokenSchema } from './authSchemas'
import { requireAuth } from './requireAuth'
import { clearSessionCookie, readSessionToken, setSessionCookie, type SessionCookieSettings } from './sessionCookie'
import type { TokenClaims, TokenService } from './tokenService'

/** Same reply whether or not the email is registered, so the API never confirms an account. */
const LINK_SENT = { message: 'If that email has an account, a link is on its way.' }

export interface AuthRouterDependencies {
  authService: AuthService
  tokens: TokenService
  /** Stricter rate limit for routes that take credentials or send email. */
  credentialLimiter: RequestHandler
  sessionCookie: SessionCookieSettings
}

/**
 * /api/auth routes. Express 5 forwards rejected promises to the error handler,
 * so handlers can simply throw.
 */
export function buildAuthRouter({ authService, tokens, credentialLimiter, sessionCookie }: AuthRouterDependencies): Router {
  const router = Router()

  /** Puts the login token in the session cookie and replies with the rest; the token never reaches page scripts. */
  const startSession = (res: Response, { token, sessionLength, ...body }: AuthResult, status = 200) => {
    setSessionCookie(res, token, sessionLength, sessionCookie)
    res.status(status).json(body)
  }

  router.get('/me', requireAuth(tokens), async (_req, res) => {
    const { userId } = res.locals.auth as TokenClaims
    res.json({ user: await authService.getProfile(userId) })
  })

  /** Like /me, but a logged-out visitor gets 200 { user: null } instead of a 401 the browser logs as an error. */
  router.get('/session', async (req, res) => {
    const token = readSessionToken(req)
    const claims = token ? tokens.verify(token) : null
    res.json({ user: claims ? await authService.getProfile(claims.userId) : null })
  })

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res, sessionCookie)
    res.status(204).end()
  })

  // Everything below accepts credentials or sends email, so it gets the stricter limit.
  router.use(credentialLimiter)

  router.post('/check-email', async (req, res) => {
    const { email } = parseInput(emailOnlySchema, req.body)
    res.json({ exists: await authService.checkEmail(email) })
  })

  router.post('/register', async (req, res) => {
    startSession(res, await authService.register(parseInput(registerSchema, req.body)), 201)
  })

  router.post('/login', async (req, res) => {
    const input = parseInput(loginSchema, req.body)
    startSession(res, await authService.login(input))
  })

  router.post('/google', async (req, res) => {
    const { code, rememberMe } = parseInput(googleSchema, req.body)
    startSession(res, await authService.continueWithGoogle(code, { rememberMe }))
  })

  router.post('/magic-link', async (req, res) => {
    await authService.requestMagicLink(parseInput(emailOnlySchema, req.body).email)
    res.status(202).json(LINK_SENT)
  })

  router.post('/magic-link/verify', async (req, res) => {
    startSession(res, await authService.verifyMagicLink(parseInput(tokenSchema, req.body).token))
  })

  router.post('/forgot-password', async (req, res) => {
    await authService.requestPasswordReset(parseInput(emailOnlySchema, req.body).email)
    res.status(202).json(LINK_SENT)
  })

  router.post('/reset-password', async (req, res) => {
    const { token, password } = parseInput(resetPasswordSchema, req.body)
    await authService.resetPassword(token, password)
    res.status(204).end()
  })

  return router
}
