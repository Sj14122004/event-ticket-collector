const tools = [
  'Publish an event with its own event code, venue, category, date, price and seats',
  'Edit details or remove an event that is no longer happening',
  'Add more seats when demand is high',
]

export function ForOrganisers() {
  return (
    <section id="organisers" className="bg-surface py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid items-center gap-12 rounded-3xl border border-line bg-stage p-8 md:p-14 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-5xl text-ink md:text-6xl">RUNNING THE SHOW?</h2>
            <p className="mt-4 text-lg leading-relaxed text-mute">
              Organiser accounts get a simple control room for every event they run.
            </p>
          </div>
          <ul className="space-y-5">
            {tools.map((tool) => (
              <li key={tool} className="flex gap-4 text-ink">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-signal" aria-hidden="true" />
                <span className="leading-relaxed">{tool}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
