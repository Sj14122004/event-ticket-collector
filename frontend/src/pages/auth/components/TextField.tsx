import type { InputHTMLAttributes, ReactNode } from 'react'

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
  error?: string
  /** Optional control shown on the label row, e.g. "Forgot password?". */
  labelAction?: ReactNode
  /** Optional control shown inside the right edge of the input, e.g. a show/hide toggle. */
  trailing?: ReactNode
}

/** Labelled input with an inline error message wired up for screen readers. */
export function TextField({ id, label, error, labelAction, trailing, className = '', ...inputProps }: TextFieldProps) {
  const errorId = `${id}-error`
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-zinc-800">{label}</label>
        {labelAction}
      </div>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`h-12 w-full rounded-lg border bg-white px-3.5 text-base text-zinc-900 transition-colors placeholder:text-zinc-400 ${
            error ? 'border-accent' : 'border-zinc-300 hover:border-zinc-400'
          } ${trailing ? 'pr-20' : ''} ${className}`}
          {...inputProps}
        />
        {trailing && <div className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</div>}
      </div>
      {error && <p id={errorId} className="mt-1.5 text-sm text-accent-deep">{error}</p>}
    </div>
  )
}
