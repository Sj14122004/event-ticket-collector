import { listSaved } from '../../../services/api'
import { EventGrid } from '../components/EventGrid'
import { replaceEvent } from '../eventList'
import { useLoad } from '../useLoad'

/** Events the user bookmarked, soonest first. Unsaving one takes it off the list. */
export function SavedSection({ onDiscover }: { onDiscover: () => void }) {
  const saved = useLoad(listSaved)
  const list = saved.data ?? []

  return (
    <section aria-labelledby="saved-heading">
      <h2 id="saved-heading" className="text-xl font-bold text-white">Saved events</h2>
      {saved.error ? (
        <p role="alert" className="mt-4 text-signal">{saved.error}</p>
      ) : saved.loading && !saved.data ? (
        <p className="mt-4 text-mute">Loading…</p>
      ) : list.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-line bg-surface p-6 text-mute">
          Nothing saved yet. Tap the bookmark on any event in{' '}
          <button type="button" onClick={onDiscover} className="font-semibold text-signal underline-offset-4 hover:underline">
            Discover
          </button>{' '}
          to keep it here.
        </p>
      ) : (
        <EventGrid
          events={list}
          onChange={(event, now) => saved.setData(replaceEvent(list, event, now && now.saved ? now : null))}
        />
      )}
    </section>
  )
}
