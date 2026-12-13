import type { ButtonHTMLAttributes } from 'react'
import { Spinner } from './Spinner'

type Variant = 'primary' | 'secondary'

const variantStyles: Record<Variant, string> = {
  primary: 'bg-accent text-white hover:bg-accent-deep disabled:hover:bg-accent',
  secondary: 'border border-zinc-300 bg-white text-zinc-900 hover:border-zinc-400 hover:bg-zinc-50',
}

interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  /** Shows a spinner and blocks clicks while an action is in flight. */
  loading?: boolean
}

/** Full-width, 48px-tall button used for every action in the auth card. */
export function ActionButton({ variant = 'primary', loading = false, disabled, className = '', children, ...rest }: ActionButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-lg px-4 text-[15px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${variantStyles[variant]} ${className}`}
    >
      {loading && <Spinner />}
      {children}
    </button>
  )
}
