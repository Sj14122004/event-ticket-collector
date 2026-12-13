import type { AuthMode } from '../types'

const options: { mode: AuthMode; label: string }[] = [
  { mode: 'login', label: 'Log in' },
  { mode: 'signup', label: 'Sign up' },
]

/** Log in / Sign up switch at the top of the auth card. */
export function ModeToggle({ mode, onChange }: { mode: AuthMode; onChange: (mode: AuthMode) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1" role="group" aria-label="Log in or sign up">
      {options.map((option) => (
        <button
          key={option.mode}
          type="button"
          aria-pressed={mode === option.mode}
          onClick={() => onChange(option.mode)}
          className={`h-10 rounded-lg text-sm font-semibold transition-colors ${
            mode === option.mode ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
