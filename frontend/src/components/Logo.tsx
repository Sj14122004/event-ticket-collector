
/** Brand mark: a red ticket punch hole next to the wordmark. */
export function Logo() {
  return (
    <a href="/" className="flex items-center gap-2" aria-label="Encore home">
      <span className="grid h-7 w-7 place-items-center rounded-md bg-signal" aria-hidden="true">
        <span className="h-2.5 w-2.5 rounded-full bg-stage" />
      </span>
      <span className="font-display text-2xl tracking-wide text-ink">ENCORE</span>
    </a>
  )
}
