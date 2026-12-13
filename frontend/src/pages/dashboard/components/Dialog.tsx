import { useEffect, useRef, type ReactNode } from 'react'
import { CloseIcon } from './Icons'

/** A modal dialog on the dashboard's surface colours. Escape and the close button both call onClose. */
export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onClose={onClose}
      className={`dashboard m-auto w-[calc(100%-2.5rem)] ${wide ? 'max-w-lg' : 'max-w-sm'} rounded-2xl border border-line bg-surface p-6 text-ink backdrop:bg-black/70`}
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id="dialog-title" className="text-lg font-bold text-white">{title}</h2>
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
