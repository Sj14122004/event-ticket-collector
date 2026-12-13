/** A key with a person: the usual sign for passkeys. */
export function PasskeyGlyph({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="7.5" r="3.5" />
      <path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5 1.2 0 2.3.3 3.2.9" />
      <circle cx="17.5" cy="12.5" r="2.5" />
      <path d="M17.5 15v6M17.5 18.5h2" />
    </svg>
  )
}
