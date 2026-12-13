import { Router, type RequestHandler } from 'express'
import { parseInput } from '../../shared/http/validate'
import type { AuthService } from './authService'
import { emailOnlySchema, googleSchema, loginSchema, registerSchema, resetPasswordSchema, tokenSchema } from './authSchemas'
import { requireAuth } from './requireAuth'
import type { TokenClaims, TokenService } from './tokenService'

/** Same reply whether or not the email is registered, so the API never confirms an account. */
const LINK_SENT = { message: 'If that email has an account, a link is on its way.' }

/**
 * /api/auth routes. Express 5 forwards rejected promises to the error handler,
 * so handlers can simply throw.
 */
export function buildAuthRouter(authService: AuthService, tokens: TokenService, credentialLimiter: RequestHandler): Router {
  const router = Router()

  router.get('/me', requireAuth(tokens), async (_req, res) => {
    const { userId } = res.locals.auth as TokenClaims
    res.json({ user: await authService.getProfile(userId) })
  })

  // Everything below accepts credentials or sends email, so it gets the stricter limit.
  router.use(credentialLimiter)

  router.post('/check-email', async (req, res) => {
    const { email } = parseInput(emailOnlySchema, req.body)
    res.json({ exists: await authService.checkEmail(email) })
  })

  router.post('/register', async (req, res) => {
    res.status(201).json(await authService.register(parseInput(registerSchema, req.body)))
  })

  router.post('/login', async (req, res) => {
    res.json(await authService.login(parseInput(loginSchema, req.body)))
  })

  router.post('/google', async (req, res) => {
    const { code, rememberMe } = parseInput(googleSchema, req.body)
    res.json(await authService.continueWithGoogle(code, { rememberMe }))
  })

  router.post('/magic-link', async (req, res) => {
    await authService.requestMagicLink(parseInput(emailOnlySchema, req.body).email)
    res.status(202).json(LINK_SENT)
  })

  router.post('/magic-link/verify', async (req, res) => {
    res.json(await authService.verifyMagicLink(parseInput(tokenSchema, req.body).token))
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
