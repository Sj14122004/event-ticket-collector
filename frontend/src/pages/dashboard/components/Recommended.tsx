import type { RecommendedEvent } from '../../../data/dashboardData'
import { GiftIcon } from './Icons'

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })

/** Events picked for the user, filtered by the search box in the top bar. */
export function Recommended({ events, search, onClearSearch }: { events: RecommendedEvent[]; search: string; onClearSearch: () => void }) {
  const query = search.trim().toLowerCase()
  const shown = query ? events.filter((event) => `${event.title} ${event.venue}`.toLowerCase().includes(query)) : events

  return (
    <section id="recommended" aria-labelledby="recommended-heading" className="scroll-mt-20">
      <h2 id="recommended-heading" className="text-xl font-bold text-white">
        {query ? `Results for “${search.trim()}”` : 'Recommended for you'}
      </h2>
      {shown.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-line bg-surface p-6 text-mute">
          Nothing matches that yet.{' '}
          <button type="button" onClick={onClearSearch} className="font-semibold text-signal underline-offset-4 hover:underline">Clear the search</button>{' '}
          to see every recommendation.
        </p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {shown.map((event) => (
            <li key={event.id} className="group overflow-hidden rounded-2xl border border-line bg-surface">
              <div className="aspect-[16/9] overflow-hidden">
                <img src={event.image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
              </div>
              <div className="p-4">
                <h3 className="font-bold text-white">{event.title}</h3>
                <p className="mt-0.5 text-sm text-mute">
                  {dateFormat.format(event.date)}, {event.venue}. From ${event.price}
                </p>
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-signal">
                  <GiftIcon className="h-3.5 w-3.5" />
                  {event.perk}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
