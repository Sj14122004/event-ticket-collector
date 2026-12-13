import { useEffect, useState } from 'react'
import { EVENT_CATEGORIES, searchEvents, type EventCategory } from '../../../services/api'
import { useCurrentUser } from '../../../components/currentUser'
import { EventFormDialog } from '../components/EventFormDialog'
import { EventGrid } from '../components/EventGrid'
import { replaceEvent } from '../eventList'
import { PlusIcon } from '../components/Icons'
import { PillButton } from '../components/Panel'
import { useDashboard } from '../dashboardContext'
import { useLoad } from '../useLoad'

const SEARCH_DELAY_MS = 300

/** Every upcoming event, searchable from the top bar, by city and category; admins can add one. */
export function DiscoverSection({ search, onClearSearch }: { search: string; onClearSearch: () => void }) {
  const { settings, notify } = useDashboard()
  const city = settings.data?.city ?? undefined
  const [category, setCategory] = useState<EventCategory | undefined>()
  const [everywhere, setEverywhere] = useState(false)
  const [adding, setAdding] = useState(false)
  const isAdmin = useCurrentUser().role === 'admin'
  const [q, setQ] = useState(search.trim())

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [search])

  const where = everywhere ? undefined : city
  const events = useLoad(() => searchEvents({ q, category, city: where }), `${q}|${category}|${where}`)
  const list = events.data ?? []

  const chip = (active: boolean) =>
    `shrink-0 rounded-full px-3 py-1 text-sm font-semibold capitalize ${active ? 'bg-signal text-white' : 'border border-line text-mute hover:text-ink'}`

  return (
    <section aria-labelledby="discover-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="discover-heading" className="text-xl font-bold text-white">
          {q ? `Results for “${q}”` : where ? `Upcoming in ${where}` : 'Upcoming everywhere'}
        </h2>
        {isAdmin && (
          <PillButton tone="red" onClick={() => setAdding(true)}>
            <PlusIcon className="h-4 w-4" />
            Add an event
          </PillButton>
        )}
      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Category">
        <button type="button" className={chip(!category)} aria-pressed={!category} onClick={() => setCategory(undefined)}>
          All
        </button>
        {EVENT_CATEGORIES.map((c) => (
          <button key={c} type="button" className={chip(category === c)} aria-pressed={category === c} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>
      {city && (
        <label className="mt-3 flex w-fit items-center gap-2 text-sm text-mute">
          <input type="checkbox" checked={everywhere} onChange={(e) => setEverywhere(e.target.checked)} className="accent-signal" />
          Show events outside {city}
        </label>
      )}

      {events.error ? (
        <p role="alert" className="mt-4 rounded-2xl border border-line bg-surface p-6 text-signal">{events.error}</p>
      ) : events.loading && !events.data ? (
        <p className="mt-4 text-mute">Loading events…</p>
      ) : list.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-line bg-surface p-6 text-mute">
          Nothing matches yet.{' '}
          {q && (
            <button type="button" onClick={onClearSearch} className="font-semibold text-signal underline-offset-4 hover:underline">
              Clear the search
            </button>
          )}{' '}
          {where && !everywhere && (
            <button type="button" onClick={() => setEverywhere(true)} className="font-semibold text-signal underline-offset-4 hover:underline">
              Look outside {where}
            </button>
          )}
        </p>
      ) : (
        <EventGrid events={list} onChange={(event, now) => events.setData(replaceEvent(list, event, now))} />
      )}

      {adding && (
        <EventFormDialog
          onClose={() => setAdding(false)}
          onSaved={(event) => {
            setAdding(false)
            events.reload()
            notify(`${event.name} is live. Code ${event.code}.`)
          }}
        />
      )}
    </section>
  )
}
