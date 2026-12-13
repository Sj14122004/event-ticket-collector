type Tone = 'light' | 'dark'

/** Brand mark: a red ticket punch hole next to the wordmark. Use `tone="dark"` on light backgrounds. */
export function Logo({ tone = 'light' }: { tone?: Tone }) {
  return (
    <a href="/" className="inline-flex items-center gap-2" aria-label="Encore home">
      <span className="grid h-7 w-7 place-items-center rounded-md bg-signal" aria-hidden="true">
        <span className={`h-2.5 w-2.5 rounded-full ${tone === 'light' ? 'bg-stage' : 'bg-white'}`} />
      </span>
      <span className={`font-display text-2xl tracking-wide ${tone === 'light' ? 'text-ink' : 'text-zinc-900'}`}>ENCORE</span>
    </a>
  )
}
