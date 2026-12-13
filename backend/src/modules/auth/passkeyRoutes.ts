import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'
import { Router, type RequestHandler, type Response } from 'express'
import { parseInput } from '../../shared/http/validate'
import { passkeyLoginSchema, passkeyRegistrationSchema } from './authSchemas'
import type { PasskeyService } from './passkeyService'
import { requireAuth } from './requireAuth'
import {
  clearChallengeCookie,
  readChallengeId,
  setChallengeCookie,
  setSessionCookie,
  type SessionCookieSettings,
} from './sessionCookie'
import type { TokenClaims, TokenService } from './tokenService'

export interface PasskeyRouterDependencies {
  passkeyService: PasskeyService
  tokens: TokenService
  /** Stricter rate limit for routes that take credentials. */
  credentialLimiter: RequestHandler
  sessionCookie: SessionCookieSettings
}

const signedInUser = (res: Response) => (res.locals.auth as TokenClaims).userId

/**
 * /api/auth/passkeys routes. Each ceremony is two requests: "options" makes a challenge (its id
 * goes in a cookie) and "verify" checks the browser's answer to it. The challenge cookie is
 * cleared on verify whatever the outcome, since a challenge can only be used once.
 */
export function buildPasskeyRouter({ passkeyService, tokens, credentialLimiter, sessionCookie }: PasskeyRouterDependencies): Router {
  const router = Router()
  const signedIn = requireAuth(tokens)

  router.get('/', signedIn, async (_req, res) => {
    res.json({ passkeys: await passkeyService.list(signedInUser(res)) })
  })

  router.delete('/:id', signedIn, async (req, res) => {
    await passkeyService.remove(signedInUser(res), req.params.id)
    res.status(204).end()
  })

  // Everything below takes part in a ceremony, so it gets the stricter limit.
  router.use(credentialLimiter)

  router.post('/register/options', signedIn, async (_req, res) => {
    const { challengeId, options } = await passkeyService.startRegistration(signedInUser(res))
    setChallengeCookie(res, challengeId, sessionCookie)
    res.json({ options })
  })

  router.post('/register/verify', signedIn, async (req, res) => {
    const { response, name } = parseInput(passkeyRegistrationSchema, req.body)
    const challengeId = readChallengeId(req)
    clearChallengeCookie(res, sessionCookie)
    // The schema checked the shape; SimpleWebAuthn checks everything inside.
    const passkey = await passkeyService.finishRegistration(signedInUser(res), { challengeId, response: response as RegistrationResponseJSON, name })
    res.status(201).json({ passkey })
  })

  router.post('/login/options', async (_req, res) => {
    const { challengeId, options } = await passkeyService.startLogin()
    setChallengeCookie(res, challengeId, sessionCookie)
    res.json({ options })
  })

  router.post('/login/verify', async (req, res) => {
    const { response } = parseInput(passkeyLoginSchema, req.body)
    const challengeId = readChallengeId(req)
    clearChallengeCookie(res, sessionCookie)
    const { token, user, sessionLength } = await passkeyService.finishLogin(challengeId, response as AuthenticationResponseJSON)
    setSessionCookie(res, token, sessionLength, sessionCookie)
    res.json({ user })
  })

  return router
}
