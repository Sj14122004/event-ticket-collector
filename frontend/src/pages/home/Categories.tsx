const categories = [
  { name: 'Concerts', body: 'Headliners, tours and late-night sets.' },
  { name: 'Conferences', body: 'Talks, summits and workshops worth the trip.' },
  { name: 'Sports', body: 'Match days, finals and race weekends.' },
  { name: 'Theatre', body: 'Plays, musicals and opening nights.' },
]

/** A vinyl record drawn in CSS: grooves from a repeating gradient, a red centre label. */
function Disc() {
  return (
    <div
      className="relative mx-auto aspect-square w-40 rounded-full bg-[repeating-radial-gradient(circle,#18181b_0,#18181b_2px,#27272a_3px,#18181b_4px)] shadow-[inset_0_0_0_1px_#2a2a30]"
      aria-hidden="true"
    >
      <div className="absolute inset-[34%] grid place-items-center rounded-full bg-signal">
        <span className="h-2.5 w-2.5 rounded-full bg-stage" />
      </div>
    </div>
  )
}

export function Categories() {
  return (
    <section id="categories" className="bg-surface py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-5xl text-ink md:text-6xl">EVERY KIND OF NIGHT OUT</h2>
          <p className="mt-4 text-lg text-mute">Filter by category to see only what you are into.</p>
        </div>
        <ul className="mt-14 grid gap-12 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((category) => (
            <li key={category.name} className="text-center">
              <Disc />
              <h3 className="mt-6 text-lg font-bold text-ink">{category.name}</h3>
              <p className="mt-1 text-mute">{category.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
