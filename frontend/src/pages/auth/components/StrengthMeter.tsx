import { getPasswordStrength } from '../validation'

const barColours = ['bg-zinc-200', 'bg-red-500', 'bg-amber-500', 'bg-lime-600', 'bg-emerald-600']

/** Four bars that fill as the password gets stronger, plus a text label. */
export function StrengthMeter({ password }: { password: string }) {
  if (!password) return null
  const { score, label } = getPasswordStrength(password)
  return (
    <div className="mt-1.5 flex items-center gap-3">
      <div className="grid flex-1 grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((bar) => (
          <span key={bar} className={`h-1.5 rounded-full transition-colors ${bar <= score ? barColours[score] : 'bg-zinc-200'}`} />
        ))}
      </div>
      <p className="w-16 text-right text-xs font-medium text-zinc-600">
        <span className="sr-only">Password strength: </span>{label}
      </p>
    </div>
  )
}
