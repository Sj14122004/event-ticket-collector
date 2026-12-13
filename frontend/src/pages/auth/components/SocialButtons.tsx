import type { ReactNode } from 'react'
import type { SocialProvider } from '../types'
import { ActionButton } from './ActionButton'
import { AppleIcon, GoogleIcon, PasskeyIcon } from './ProviderIcons'

const providers: { id: SocialProvider; label: string; icon: ReactNode }[] = [
  { id: 'google', label: 'Continue with Google', icon: <GoogleIcon /> },
  { id: 'apple', label: 'Continue with Apple', icon: <AppleIcon /> },
  { id: 'passkey', label: 'Sign in with Passkey', icon: <PasskeyIcon /> },
]

interface SocialButtonsProps {
  loadingProvider: SocialProvider | null
  disabled: boolean
  onSelect: (provider: SocialProvider) => void
}

/** One-click sign-in options shown above the email field. */
export function SocialButtons({ loadingProvider, disabled, onSelect }: SocialButtonsProps) {
  return (
    <div className="grid gap-2.5">
      {providers.map((provider) => {
        const loading = loadingProvider === provider.id
        return (
          <ActionButton key={provider.id} type="button" variant="secondary" loading={loading} disabled={disabled} onClick={() => onSelect(provider.id)}>
            {!loading && provider.icon}
            {provider.label}
          </ActionButton>
        )
      })}
    </div>
  )
}
