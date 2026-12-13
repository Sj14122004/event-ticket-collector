import type { ReactNode } from 'react'

interface CheckboxProps {
  id: string
  checked: boolean
  onChange: (checked: boolean) => void
  error?: string
  children: ReactNode
}

export function Checkbox({ id, checked, onChange, error, children }: CheckboxProps) {
  const errorId = `${id}-error`
  return (
    <div>
      <div className="flex min-h-11 items-center gap-3">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="h-5 w-5 shrink-0 cursor-pointer accent-accent"
        />
        <label htmlFor={id} className="cursor-pointer text-sm text-zinc-700">{children}</label>
      </div>
      {error && <p id={errorId} className="text-sm text-accent-deep">{error}</p>}
    </div>
  )
}
