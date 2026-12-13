import { useState, type FormEvent } from 'react'
import { AuthError, logIn, sendMagicLink, sendPasswordReset, type AuthUser } from '../../../services/mockAuthService'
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
  const { email, failedAttempts, onFailedAttempt, onEditEmail, onLoggedIn, onMagicLinkSent, onResetLinkSent } = props
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [robotVerified, setRobotVerified] = useState(false)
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
    if (needsRobotCheck && !robotVerified) {
      setErrors({ robot: 'Tick the box to confirm you are not a robot.' })
      return
    }
    setErrors({})
    setPending('login')
    try {
      onLoggedIn(await logIn(email, password, rememberMe))
    } catch (error) {
      if (error instanceof AuthError && error.code === 'WRONG_PASSWORD') {
        onFailedAttempt()
        setRobotVerified(false) // a human check is single-use, like a Turnstile token
        setErrors({ password: 'That password is not right. Try again, or get a magic link instead.' })
      } else {
        setErrors({ form: 'Something went wrong while logging in. Try again.' })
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
    } catch {
      setErrors({ form: 'We could not send that email. Try again.' })
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="space-y-5">
      <EmailBadge email={email} onEdit={onEditEmail} />

      <form noValidate onSubmit={handleSubmit} className="space-y-4">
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
            verified={robotVerified}
            error={errors.robot}
            onVerifiedChange={(verified) => {
              setRobotVerified(verified)
              if (verified) setErrors({ ...errors, robot: undefined })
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
