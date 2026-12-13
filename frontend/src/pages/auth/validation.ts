const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const MIN_PASSWORD_LENGTH = 8

/** Failed logins allowed before the "I am not a robot" check appears. */
export const ROBOT_CHECK_AFTER_FAILURES = 3

export const isValidEmail = (email: string) => EMAIL_PATTERN.test(email.trim())

const STRENGTH_LABELS = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'] as const

export interface PasswordStrength {
  /** 0 (empty or too weak) to 4 (strong). */
  score: number
  label: (typeof STRENGTH_LABELS)[number]
}

/** Scores a password on length, mixed case, digits and symbols. Short passwords never score above 1. */
export function getPasswordStrength(password: string): PasswordStrength {
  const checks = [
    password.length >= MIN_PASSWORD_LENGTH,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ]
  let score = checks.filter(Boolean).length
  if (password.length < MIN_PASSWORD_LENGTH) score = Math.min(score, 1)
  return { score, label: STRENGTH_LABELS[score] }
}
