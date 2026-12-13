import { useState, type FormEvent } from 'react'
import { AuthError, checkEmailExists } from '../../../services/authService'
import { ActionButton } from '../components/ActionButton'
import { SocialButtons } from '../components/SocialButtons'
import { TextField } from '../components/TextField'
import type { SocialProvider } from '../types'
import { isValidEmail } from '../validation'

interface EmailStepProps {
  initialEmail: string
  onEmailChecked: (email: string, hasAccount: boolean) => void
  onProviderSignIn: (provider: SocialProvider) => Promise<void>
}

/** Step 1: one-click providers, or an email that decides whether we log in or sign up. */
export function EmailStep({ initialEmail, onEmailChecked, onProviderSignIn }: EmailStepProps) {
  const [email, setEmail] = useState(initialEmail)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [providerLoading, setProviderLoading] = useState<SocialProvider | null>(null)
  const busy = checking || providerLoading !== null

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

  async function handleProvider(provider: SocialProvider) {
    setProviderLoading(provider)
    try {
      await onProviderSignIn(provider)
    } catch {
      setError('That sign-in did not go through. Try again or use your email.')
    } finally {
      setProviderLoading(null)
    }
  }

  return (
    <div className="space-y-5">
      <SocialButtons loadingProvider={providerLoading} disabled={busy} onSelect={handleProvider} />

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
