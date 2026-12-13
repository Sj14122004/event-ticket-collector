import type { ReactNode } from 'react'
import { ActionButton } from '../components/ActionButton'

interface NoticeStepProps {
  icon: ReactNode
  title: string
  message: ReactNode
  actionLabel?: string
  onAction?: () => void
}

/** A centred confirmation, used for "magic link sent", "reset link sent" and the success state. */
export function NoticeStep({ icon, title, message, actionLabel, onAction }: NoticeStepProps) {
  return (
    <div className="py-4 text-center" role="status">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-accent/10 text-accent">{icon}</div>
      <h2 className="mt-5 text-xl font-bold text-zinc-900">{title}</h2>
      <p className="mx-auto mt-2 max-w-xs leading-relaxed text-zinc-600">{message}</p>
      {actionLabel && onAction && (
        <ActionButton type="button" variant="secondary" className="mt-7" onClick={onAction}>{actionLabel}</ActionButton>
      )}
    </div>
  )
}

export function InboxIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3.5 6.5 12 13l8.5-6.5" />
    </svg>
  )
}

export function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5 10 17 19 7.5" />
    </svg>
  )
}
