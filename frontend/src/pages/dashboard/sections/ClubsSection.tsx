import { useState } from 'react'
import { listClubs, type Club, type EncoreEvent } from '../../../services/api'
import { useDashboard } from '../dashboardContext'
import { EventGrid } from '../components/EventGrid'
import { replaceEvent } from '../eventList'
import { useLoad } from '../useLoad'

/** Dance clubs in the user's city, each with its upcoming nights, booked like any event. */
export function ClubsSection() {
  const { settings } = useDashboard()
  const city = settings.data?.city ?? undefined
  const [everywhere, setEverywhere] = useState(false)
  const where = everywhere ? undefined : city
  const clubs = useLoad(() => listClubs(where), where ?? '')
  const list = clubs.data ?? []

  function updateNight(club: Club, event: EncoreEvent, now: EncoreEvent | null) {
    clubs.setData(list.map((c) => (c.id === club.id ? { ...c, nights: replaceEvent(c.nights, event, now) } : c)))
  }

  return (
    <section aria-labelledby="clubs-heading">
      <h2 id="clubs-heading" className="text-xl font-bold text-white">
        {where ? `Clubs in ${where}` : 'Clubs everywhere'}
      </h2>
      <p className="mt-1 text-sm text-mute">Pick a club night and book entry, just like any event.</p>
      {city && (
        <label className="mt-3 flex w-fit items-center gap-2 text-sm text-mute">
          <input type="checkbox" checked={everywhere} onChange={(e) => setEverywhere(e.target.checked)} className="accent-signal" />
          Show clubs outside {city}
        </label>
      )}

      {clubs.error ? (
        <p role="alert" className="mt-4 rounded-2xl border border-line bg-surface p-6 text-signal">{clubs.error}</p>
      ) : clubs.loading && !clubs.data ? (
        <p className="mt-4 text-mute">Loading clubs…</p>
      ) : list.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-line bg-surface p-6 text-mute">No clubs here yet. Try showing clubs in other cities.</p>
      ) : (
        <ul className="mt-6 space-y-10">
          {list.map((club) => (
            <li key={club.id} aria-labelledby={`club-${club.id}`}>
              <div className="relative overflow-hidden rounded-2xl border border-line bg-black">
                <img src={club.imageUrl} alt="" loading="lazy" className="h-44 w-full object-cover opacity-80 sm:h-52" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-5">
                  <h3 id={`club-${club.id}`} className="font-display text-3xl tracking-wide text-white">{club.name}</h3>
                  <p className="text-sm text-zinc-300">{club.music}</p>
                  <p className="text-xs text-zinc-400">
                    {club.area}, {club.city}. Open {club.hours}
                  </p>
                </div>
              </div>
              {club.nights.length === 0 ? (
                <p className="mt-3 text-sm text-mute">No nights on sale right now. Check back soon.</p>
              ) : (
                <EventGrid events={club.nights} onChange={(event, now) => updateNight(club, event, now)} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
