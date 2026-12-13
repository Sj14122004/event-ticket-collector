import { Router, type RequestHandler, type Response } from 'express'
import { z } from 'zod'
import { parseInput } from '../../shared/http/validate'
import { newPassword } from '../auth/authSchemas'
import { requireAuth } from '../auth/requireAuth'
import type { TokenClaims, TokenService } from '../auth/tokenService'
import { THEMES, type SettingsService } from './settingsService'

const profileSchema = z.object({
  name: z.string({ error: 'Enter your name.' }).trim().min(2, 'Enter your name.').max(100, 'Use 100 characters or fewer.'),
})

const locationSchema = z.union(
  [
    z.object({ city: z.string().trim().min(1).max(60) }),
    z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }),
  ],
  { error: 'Choose a city, or share your location.' },
)

const appearanceSchema = z.object({ theme: z.enum(THEMES, { error: `Choose one of: ${THEMES.join(', ')}.` }) })

const passwordSchema = z.object({
  currentPassword: z.string().max(128).optional(),
  newPassword,
})

export interface SettingsRouterDependencies {
  settingsService: SettingsService
  tokens: TokenService
  writeLimiter: RequestHandler
  /** Changing a password checks one, so it shares the sign-in limit. */
  credentialLimiter: RequestHandler
}

const userIdOf = (res: Response) => (res.locals.auth as TokenClaims).userId

/** /api/me: the signed-in user's own settings. Every route needs a session. */
export function buildSettingsRouter({ settingsService, tokens, writeLimiter, credentialLimiter }: SettingsRouterDependencies): Router {
  const router = Router()
  router.use(requireAuth(tokens))

  router.get('/settings', async (_req, res) => {
    res.json({ settings: await settingsService.get(userIdOf(res)) })
  })

  router.patch('/profile', writeLimiter, async (req, res) => {
    res.json({ settings: await settingsService.updateProfile(userIdOf(res), parseInput(profileSchema, req.body)) })
  })

  router.put('/location', writeLimiter, async (req, res) => {
    res.json({ settings: await settingsService.updateLocation(userIdOf(res), parseInput(locationSchema, req.body)) })
  })

  router.put('/appearance', writeLimiter, async (req, res) => {
    res.json({ settings: await settingsService.updateAppearance(userIdOf(res), parseInput(appearanceSchema, req.body)) })
  })

  router.post('/password', credentialLimiter, async (req, res) => {
    await settingsService.changePassword(userIdOf(res), parseInput(passwordSchema, req.body))
    res.status(204).end()
  })

  return router
}
