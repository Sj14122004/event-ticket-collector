import { useEffect, useState, type FormEvent } from 'react'
import {
  AuthError,
  checkEmailExists,
  continueWithGoogle,
  isGoogleSignInConfigured,
  isPasskeySupported,
  preloadGoogleSignIn,
  signInWithPasskey,
  type AuthUser,
} from '../../../services/authService'
import { ActionButton } from '../components/ActionButton'
import { SocialButtons } from '../components/SocialButtons'
import { TextField } from '../components/TextField'
import type { SocialProvider } from '../types'
import { isValidEmail } from '../validation'

const PROVIDER_NAMES: Record<SocialProvider, string> = { google: 'Google', apple: 'Apple', passkey: 'Passkey' }

interface EmailStepProps {
  initialEmail: string
  onEmailChecked: (email: string, hasAccount: boolean) => void
  onSocialSignIn: (user: AuthUser, isNewAccount: boolean, provider: SocialProvider) => void
}

/** Step 1: one-click providers, or an email that decides whether we log in or sign up. */
export function EmailStep({ initialEmail, onEmailChecked, onSocialSignIn }: EmailStepProps) {
  const [email, setEmail] = useState(initialEmail)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [providerLoading, setProviderLoading] = useState<SocialProvider | null>(null)
  const [providerMessage, setProviderMessage] = useState<{ text: string; isError: boolean } | null>(null)
  const busy = checking || providerLoading !== null

  // Google's popup must open straight from the click, so its script is fetched ahead of time.
  useEffect(() => {
    preloadGoogleSignIn().catch(() => {})
  }, [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!isValidEmail(email)) {
      setError('Enter a valid email address, like name@example.com.')
      return
    }
    setChecking(true)
    try {
      const hasAccount = await checkEmailExists(email)
      onEmailChecked(email.trim(), hasAccount)
    } catch (error) {
      setError(error instanceof AuthError ? error.message : 'We could not check that email. Try again.')
    } finally {
      setChecking(false)
    }
  }

  async function handlePasskey() {
    if (!isPasskeySupported()) {
      setProviderMessage({ text: 'This browser can’t use passkeys. Use your email instead.', isError: true })
      return
    }
    setProviderMessage(null)
    setProviderLoading('passkey')
    try {
      const user = await signInWithPasskey()
      if (user) onSocialSignIn(user, false, 'passkey')
    } catch (error) {
      const text = error instanceof AuthError ? error.message : 'Passkey sign-in did not go through. Try again or use your email.'
      setProviderMessage({ text, isError: true })
    } finally {
      setProviderLoading(null)
    }
  }

  async function handleProvider(provider: SocialProvider) {
    if (provider === 'passkey') return handlePasskey()
    if (provider !== 'google' || !isGoogleSignInConfigured) {
      setProviderMessage({ text: `${PROVIDER_NAMES[provider]} sign-in is coming soon. Use your email for now.`, isError: false })
      return
    }
    setProviderMessage(null)
    setProviderLoading('google')
    try {
      const result = await continueWithGoogle() // opens Google's popup right away, inside this click
      if (result) onSocialSignIn(result.user, result.isNewAccount, 'google')
    } catch (error) {
      const text = error instanceof AuthError ? error.message : 'Google sign-in did not go through. Try again or use your email.'
      setProviderMessage({ text, isError: true })
    } finally {
      setProviderLoading(null)
    }
  }

  return (
    <div className="space-y-4">
      <SocialButtons loadingProvider={providerLoading} disabled={busy} onSelect={handleProvider} />
      {providerMessage && (
        <p role="alert" className={`text-sm ${providerMessage.isError ? 'text-accent-deep' : 'text-zinc-600'}`}>
          {providerMessage.text}
        </p>
      )}

      <div className="flex items-center gap-3 text-sm text-zinc-500">
        <span className="h-px flex-1 bg-zinc-200" />
        or
        <span className="h-px flex-1 bg-zinc-200" />
      </div>

      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <TextField
          id="email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="name@example.com"
          value={email}
          error={error}
          onChange={(event) => {
            setEmail(event.target.value)
            if (error) setError('')
          }}
        />
        <ActionButton type="submit" loading={checking} disabled={busy}>Continue</ActionButton>
      </form>
    </div>
  )
}
