import { useEffect, useId, useRef, type ReactNode } from 'react'
import { CloseIcon } from './Icons'

const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' }

/** A modal dialog on the dashboard's surface colours. Escape and the close button both call onClose. Long content scrolls. */
export function Dialog({ title, onClose, children, wide = false, size = wide ? 'md' : 'sm' }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; size?: keyof typeof widths }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className={`dashboard m-auto w-[calc(100%-2.5rem)] ${widths[size]} max-h-[calc(100dvh-2.5rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-6 text-ink backdrop:bg-black/70`}
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-lg font-bold text-white">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="-m-1 rounded-md p-1 text-mute hover:text-white">
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>
      <div className="mt-4">{children}</div>
    </dialog>
  )
}

export const fieldClass =
  'h-10 w-full rounded-lg border border-line bg-stage px-3 text-sm text-ink placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none'

/** A labelled form field with its error message underneath. */
export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-zinc-300">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs font-semibold text-signal">{error}</span>}
    </label>
  )
}
