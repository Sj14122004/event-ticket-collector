import { z } from 'zod'

const email = z
  .string({ error: 'Enter your email address.' })
  .trim()
  .max(254, 'That email address is too long.')
  .pipe(z.email({ error: 'Enter a valid email address, like name@example.com.' }))

/** New passwords. The upper limit keeps hashing cost bounded. */
const newPassword = z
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
