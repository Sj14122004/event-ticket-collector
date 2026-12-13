import { useState } from 'react'
import { listClubs, type Club, type EncoreEvent } from '../../../services/api'
import { useDashboard } from '../dashboardContext'
import { Dialog } from '../components/Dialog'
import { EventGrid } from '../components/EventGrid'
import { Reviews } from '../components/Reviews'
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

  /** The club in the full view, by id so it shows the latest nights. */
  const [openId, setOpenId] = useState<string | null>(null)
  const opened = list.find((club) => club.id === openId)

  function updateNight(club: Club, event: EncoreEvent, now: EncoreEvent | null) {
    clubs.setData(list.map((c) => (c.id === club.id ? { ...c, nights: replaceEvent(c.nights, event, now) } : c)))
  }

  return (
    <section aria-labelledby="clubs-heading">
      <h2 id="clubs-heading" className="text-xl font-bold text-white">
        {where ? `Clubs in ${where}` : 'Clubs everywhere'}
      </h2>
      <p className="mt-1 text-sm text-mute">Open a club to see its nights, book entry and read reviews.</p>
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
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {list.map((club) => (
            <li key={club.id}>
              <button
                type="button"
                onClick={() => setOpenId(club.id)}
                className="group relative block w-full overflow-hidden rounded-2xl border border-line bg-black text-left transition-colors hover:border-zinc-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-signal"
              >
                <img src={club.imageUrl} alt="" loading="lazy" className="h-44 w-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
                <span className="absolute inset-x-0 bottom-0 block bg-gradient-to-t from-black/90 to-transparent p-4">
                  <span className="block font-display text-2xl tracking-wide text-white">{club.name}</span>
                  <span className="block text-sm text-zinc-300">{club.music}</span>
                  <span className="block text-xs text-zinc-400">{club.city}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {opened && <ClubDetails club={opened} onClose={() => setOpenId(null)} onNightChange={(event, now) => updateNight(opened, event, now)} />}
    </section>
  )
}

/** Everything about one club: picture, music, where, opening hours, its upcoming nights (each opens to book) and reviews. */
function ClubDetails({ club, onClose, onNightChange }: { club: Club; onClose: () => void; onNightChange: (event: EncoreEvent, now: EncoreEvent | null) => void }) {
  return (
    <Dialog title={club.name} onClose={onClose} size="lg">
      <img src={club.imageUrl} alt="" className="aspect-[16/9] w-full rounded-xl object-cover" />
      <p className="mt-4 text-sm font-semibold text-signal">{club.music}</p>
      <dl className="mt-3 grid gap-3 rounded-xl border border-line p-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-mute">Where</dt>
          <dd className="font-semibold text-ink">
            {club.area}, {club.city}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-mute">Open</dt>
          <dd className="font-semibold text-ink">{club.hours}</dd>
        </div>
      </dl>

      <h3 className="mt-6 text-base font-bold text-white">Upcoming nights</h3>
      {club.nights.length === 0 ? (
        <p className="mt-2 text-sm text-mute">No nights on sale right now. Check back soon.</p>
      ) : (
        <EventGrid events={club.nights} onChange={onNightChange} />
      )}

      <Reviews kind="clubs" id={club.id} />
    </Dialog>
  )
}
