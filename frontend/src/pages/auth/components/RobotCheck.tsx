import { Checkbox } from './Checkbox'

interface RobotCheckProps {
  verified: boolean
  onVerifiedChange: (verified: boolean) => void
  error?: string
}

/**
 * Placeholder human check, shown after repeated failed logins.
 * To swap in Cloudflare Turnstile later, render the Turnstile widget here and call
 * `onVerifiedChange(true)` from its success callback; the parent needs no changes.
 */
export function RobotCheck({ verified, onVerifiedChange, error }: RobotCheckProps) {
  return (
    <div className="rounded-lg border border-zinc-300 bg-zinc-50 px-3.5 py-2">
      <Checkbox id="robot-check" checked={verified} onChange={onVerifiedChange} error={error}>
        I am not a robot
      </Checkbox>
      <p className="pb-1 text-xs text-zinc-500">Added after 3 failed attempts to keep your account safe.</p>
    </div>
  )
}
