
/** Final call to action on a red band; the button is dark so it stands out against the red. */
export function ClosingCta() {
  return (
    <section className="bg-signal py-20">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-6 md:flex-row md:items-center">
        <h2 className="font-display text-5xl leading-none text-white md:text-7xl">YOUR NEXT<br />NIGHT OUT</h2>
        <div className="flex flex-col items-start gap-3">
          <p className="max-w-xs text-white/85">It takes under a minute to make an account and see what is on.</p>
          <a
            href="/register"
            className="inline-flex rounded-full bg-stage px-6 py-3 text-sm font-bold text-white hover:bg-surface focus-visible:outline-white"
          >
            Create a free account
          </a>
        </div>
      </div>
    </section>
  )
}
