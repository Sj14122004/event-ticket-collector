import { z } from 'zod'
import { PASSKEY_NAME_MAX_LENGTH } from './passkeyService'

const email = z
  .string({ error: 'Enter your email address.' })
  .trim()
  .max(254, 'That email address is too long.')
  .pipe(z.email({ error: 'Enter a valid email address, like name@example.com.' }))

/** New passwords. The upper limit keeps hashing cost bounded. */
export const newPassword = z
  .string({ error: 'Enter a password.' })
  .min(8, 'Use at least 8 characters.')
  .max(128, 'Use 128 characters or fewer.')

const token = z.string({ error: 'The link is missing its token.' }).min(1).max(256)

export const emailOnlySchema = z.object({ email })

export const registerSchema = z.object({
  name: z.string({ error: 'Enter your full name.' }).trim().min(2, 'Enter your full name.').max(100, 'Use 100 characters or fewer.'),
  email,
  password: newPassword,
})

export const loginSchema = z.object({
  email,
  password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(128),
  rememberMe: z.boolean().optional().default(false),
  captchaToken: z.string().max(2048).optional(),
})

export const tokenSchema = z.object({ token })

/** The one-time code from Google's sign-in popup. */
export const googleSchema = z.object({
  code: z.string({ error: 'The Google sign-in code is missing.' }).min(1, 'The Google sign-in code is missing.').max(2048),
  rememberMe: z.boolean().optional().default(false),
})

export const resetPasswordSchema = z.object({ token, password: newPassword })

/** base64url text, as @simplewebauthn/browser encodes every binary WebAuthn field. */
const base64url = z
  .string()
  .min(1)
  .max(8192)
  .regex(/^[A-Za-z0-9_-]+={0,2}$/, 'Expected base64url text.')

const passkeyCredential = {
  id: base64url,
  rawId: base64url,
  type: z.literal('public-key'),
  clientExtensionResults: z.record(z.string(), z.unknown()).optional().default({}),
  authenticatorAttachment: z.enum(['platform', 'cross-platform']).optional(),
}

/**
 * What the browser returns from navigator.credentials.create(). Only the shape is checked here;
 * SimpleWebAuthn verifies the contents (challenge, origin, RP ID, attestation).
 */
export const passkeyRegistrationSchema = z.object({
  response: z.object(
    {
      ...passkeyCredential,
      response: z.object({
        clientDataJSON: base64url,
        attestationObject: base64url,
        transports: z.array(z.string().max(32)).max(10).optional(),
      }),
    },
    { error: 'The passkey response is missing.' },
  ),
  name: z.string().trim().max(PASSKEY_NAME_MAX_LENGTH, `Use ${PASSKEY_NAME_MAX_LENGTH} characters or fewer.`).optional(),
})

/** What the browser returns from navigator.credentials.get(). */
export const passkeyLoginSchema = z.object({
  response: z.object(
    {
      ...passkeyCredential,
      response: z.object({
        clientDataJSON: base64url,
        authenticatorData: base64url,
        signature: base64url,
        userHandle: base64url.optional(),
      }),
    },
    { error: 'The passkey response is missing.' },
  ),
})
