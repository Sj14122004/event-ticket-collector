import { useState, type FormEvent } from 'react'
import { AuthError, logIn, sendMagicLink, sendPasswordReset, type AuthUser } from '../../../services/authService'
import { ActionButton } from '../components/ActionButton'
import { Checkbox } from '../components/Checkbox'
import { EmailBadge } from '../components/EmailBadge'
import { PasswordField } from '../components/PasswordField'
import { RobotCheck } from '../components/RobotCheck'
import { ROBOT_CHECK_AFTER_FAILURES } from '../validation'

interface PasswordStepProps {
  email: string
  failedAttempts: number
  onFailedAttempt: () => void
  /** The server wants the human check before the next login (e.g. failures from an earlier visit). */
  onCaptchaRequired: () => void
  onEditEmail: () => void
  onLoggedIn: (user: AuthUser) => void
  onMagicLinkSent: () => void
  onResetLinkSent: () => void
}

type PendingAction = 'login' | 'magic-link' | 'reset' | null

interface Errors {
  password?: string
  robot?: string
  form?: string
}

/** Step 2 for an existing account: password, remember me, magic link and reset options. */
export function PasswordStep(props: PasswordStepProps) {
  const { email, failedAttempts, onFailedAttempt, onCaptchaRequired, onEditEmail, onLoggedIn, onMagicLinkSent, onResetLinkSent } = props
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  /** Token from the human check; each one works for a single login attempt. */
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  /** Bumped after every attempt so the human check starts again with a fresh token. */
  const [robotRound, setRobotRound] = useState(0)
  const [errors, setErrors] = useState<Errors>({})
  const [pending, setPending] = useState<PendingAction>(null)

  const needsRobotCheck = failedAttempts >= ROBOT_CHECK_AFTER_FAILURES
  const busy = pending !== null

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!password) {
      setErrors({ password: 'Enter your password.' })
      return
    }
    if (needsRobotCheck && !captchaToken) {
      setErrors({ robot: 'Complete the robot check to continue.' })
      return
    }
    setErrors({})
    setPending('login')
    try {
      onLoggedIn(await logIn(email, password, rememberMe, captchaToken ?? undefined))
    } catch (error) {
      // The token has been used up: start the human check again.
      setCaptchaToken(null)
      setRobotRound((round) => round + 1)
      if (error instanceof AuthError && error.code === 'WRONG_PASSWORD') {
        onFailedAttempt()
        if (error.captchaRequired) onCaptchaRequired()
        setErrors({ password: 'That password is not right. Try again, or get a magic link instead.' })
      } else if (error instanceof AuthError && error.code === 'CAPTCHA_REQUIRED') {
        onCaptchaRequired()
        setErrors({ robot: 'Complete the robot check to continue.' })
      } else {
        setErrors({ form: error instanceof AuthError ? error.message : 'Something went wrong while logging in. Try again.' })
      }
    } finally {
      setPending(null)
    }
  }

  async function runSideAction(action: Exclude<PendingAction, 'login' | null>) {
    setErrors({})
    setPending(action)
    try {
      if (action === 'magic-link') {
        await sendMagicLink(email)
        onMagicLinkSent()
      } else {
        await sendPasswordReset(email)
        onResetLinkSent()
      }
    } catch (error) {
      setErrors({ form: error instanceof AuthError ? error.message : 'We could not send that email. Try again.' })
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="space-y-4">
      <EmailBadge email={email} onEdit={onEditEmail} />

      <form noValidate onSubmit={handleSubmit} className="space-y-3">
        <PasswordField
          id="login-password"
          label="Password"
          autoComplete="current-password"
          value={password}
          error={errors.password}
          onChange={(event) => {
            setPassword(event.target.value)
            if (errors.password) setErrors({ ...errors, password: undefined })
          }}
          labelAction={
            <button
              type="button"
              onClick={() => runSideAction('reset')}
              disabled={busy}
              className="text-sm font-semibold text-accent hover:underline disabled:opacity-60"
            >
              {pending === 'reset' ? 'Sending…' : 'Forgot password?'}
            </button>
          }
        />

        <Checkbox id="remember-me" checked={rememberMe} onChange={setRememberMe}>Remember me</Checkbox>

        {needsRobotCheck && (
          <RobotCheck
            key={robotRound}
            error={errors.robot}
            onTokenChange={(token) => {
              setCaptchaToken(token)
              if (token) setErrors((current) => ({ ...current, robot: undefined }))
            }}
          />
        )}

        {errors.form && <p className="text-sm text-accent-deep" role="alert">{errors.form}</p>}

        <ActionButton type="submit" loading={pending === 'login'} disabled={busy}>Log in</ActionButton>
      </form>

      <ActionButton type="button" variant="secondary" loading={pending === 'magic-link'} disabled={busy} onClick={() => runSideAction('magic-link')}>
        Send me a Magic Link instead
      </ActionButton>
    </div>
  )
}
