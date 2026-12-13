import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Logo } from '../../components/Logo'
import { isPasskeySupported, type AuthUser } from '../../services/authService'
import { ModeToggle } from './components/ModeToggle'
import { SavePasskeyDialog } from './components/SavePasskeyDialog'
import { CreateAccountStep } from './steps/CreateAccountStep'
import { EmailStep } from './steps/EmailStep'
import { CheckIcon, InboxIcon, NoticeStep } from './steps/NoticeStep'
import { PasswordStep } from './steps/PasswordStep'
import type { AuthMode, SocialProvider } from './types'
import { ROBOT_CHECK_AFTER_FAILURES } from './validation'

type Step = 'email' | 'details' | 'magic-link-sent' | 'reset-link-sent' | 'success'

/** Used to decide whether a step change slides forwards or backwards. */
const STEP_ORDER: Record<Step, number> = {
  email: 0,
  details: 1,
  'magic-link-sent': 2,
  'reset-link-sent': 2,
  success: 3,
}

const REDIRECT_DELAY_MS = 1600
const AFTER_SIGN_IN_PATH = '/dashboard/discover'

const subtitles: Record<AuthMode, Partial<Record<Step, string>>> = {
  login: { email: 'Log in with your email or a saved account.', details: 'Enter your password to log in.' },
  signup: { email: 'Create a free account in under a minute.', details: 'A few details and you’re in.' },
}

const firstName = (fullName: string) => fullName.trim().split(/\s+/)[0]

interface AuthCardProps {
  initialMode: AuthMode
  /** Live tagline driven by the event showcase. */
  tagline: string
}

/**
 * Identifier-first auth flow: email → (password | create account) → success → redirect to "/dashboard/discover".
 * The Log in / Sign up toggle picks which second step is shown, and flips automatically
 * once the email check finds an existing or new account.
 */
export function AuthCard({ initialMode, tagline }: AuthCardProps) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [step, setStep] = useState<Step>('email')
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const [email, setEmail] = useState('')
  const [failedAttempts, setFailedAttempts] = useState(0)
  const [successMessage, setSuccessMessage] = useState({ title: '', body: '' })
  /** Set right after a Google sign-up, while the "Save a passkey?" dialog is open. */
  const [passkeyOfferFor, setPasskeyOfferFor] = useState<AuthUser | null>(null)

  useEffect(() => {
    if (step !== 'success') return
    const timer = setTimeout(() => navigate(AFTER_SIGN_IN_PATH), REDIRECT_DELAY_MS)
    return () => clearTimeout(timer)
  }, [step, navigate])

  function goTo(next: Step) {
    setDirection(STEP_ORDER[next] >= STEP_ORDER[step] ? 'forward' : 'back')
    setStep(next)
  }

  function handleSignedIn(user: AuthUser, isNewAccount: boolean) {
    setSuccessMessage({
      title: isNewAccount ? `Welcome to Encore, ${firstName(user.name)}` : `Welcome back, ${firstName(user.name)}`,
      body: isNewAccount ? 'Your account is ready. Taking you to your dashboard…' : 'You’re logged in. Taking you to your dashboard…',
    })
    goTo('success')
  }

  function handleSocialSignIn(user: AuthUser, isNewAccount: boolean, provider: SocialProvider) {
    // New Google accounts are offered a passkey before moving on; the redirect waits for their answer.
    if (provider === 'google' && isNewAccount && isPasskeySupported()) {
      setPasskeyOfferFor(user)
      return
    }
    handleSignedIn(user, isNewAccount)
  }

  function handleEmailChecked(checkedEmail: string, hasAccount: boolean) {
    setEmail(checkedEmail)
    setMode(hasAccount ? 'login' : 'signup')
    goTo('details')
  }

  function handleModeChange(next: AuthMode) {
    setDirection('forward')
    setMode(next)
  }

  function renderStep() {
    switch (step) {
      case 'email':
        return (
          <EmailStep
            initialEmail={email}
            onEmailChecked={handleEmailChecked}
            onSocialSignIn={handleSocialSignIn}
          />
        )
      case 'details':
        return mode === 'login' ? (
          <PasswordStep
            email={email}
            failedAttempts={failedAttempts}
            onFailedAttempt={() => setFailedAttempts((count) => count + 1)}
            onCaptchaRequired={() => setFailedAttempts((count) => Math.max(count, ROBOT_CHECK_AFTER_FAILURES))}
            onEditEmail={() => goTo('email')}
            onLoggedIn={(user) => {
              setFailedAttempts(0)
              handleSignedIn(user, false)
            }}
            onMagicLinkSent={() => goTo('magic-link-sent')}
            onResetLinkSent={() => goTo('reset-link-sent')}
          />
        ) : (
          <CreateAccountStep
            email={email}
            onEditEmail={() => goTo('email')}
            onSwitchToLogin={() => handleModeChange('login')}
            onSignedUp={(user) => handleSignedIn(user, true)}
          />
        )
      case 'magic-link-sent':
        return (
          <NoticeStep
            icon={<InboxIcon />}
            title="Magic link sent, check your inbox"
            message={<>We sent a one-tap sign-in link to <strong className="text-zinc-900">{email}</strong>. It expires in 15 minutes.</>}
            actionLabel="Back to log in"
            onAction={() => goTo('details')}
          />
        )
      case 'reset-link-sent':
        return (
          <NoticeStep
            icon={<InboxIcon />}
            title="Check your inbox"
            message={<>We sent a link to reset your password to <strong className="text-zinc-900">{email}</strong>.</>}
            actionLabel="Back to log in"
            onAction={() => goTo('details')}
          />
        )
      case 'success':
        return <NoticeStep icon={<CheckIcon />} title={successMessage.title} message={successMessage.body} />
    }
  }

  const showToggle = step === 'email' || step === 'details'
  const subtitle = subtitles[mode][step]
  // A new key replays the slide/fade animation whenever the visible step (or form) changes.
  const stepKey = step === 'details' ? `details-${mode}` : step

  return (
    <div className="w-full max-w-md md:rounded-2xl md:border md:border-zinc-200 md:bg-white md:px-9 md:py-7 md:shadow-[0_40px_120px_-20px_rgba(0,0,0,0.85)]">
      <Logo tone="dark" />
      <h1 className="sr-only">{mode === 'login' ? 'Log in to Encore' : 'Sign up for Encore'}</h1>

      {showToggle && (
        <div className="mt-4">
          <ModeToggle mode={mode} onChange={handleModeChange} />
        </div>
      )}

      <p aria-live="polite" className="mt-5 text-[22px] font-bold leading-snug tracking-tight text-zinc-900">{tagline}</p>
      {subtitle && <p className="mt-1.5 text-zinc-600">{subtitle}</p>}

      <div key={stepKey} className={`mt-4 ${direction === 'forward' ? 'step-in-forward' : 'step-in-back'}`}>
        {renderStep()}
      </div>

      {passkeyOfferFor && (
        <SavePasskeyDialog
          onDone={() => {
            setPasskeyOfferFor(null)
            handleSignedIn(passkeyOfferFor, true)
          }}
        />
      )}
    </div>
  )
}
