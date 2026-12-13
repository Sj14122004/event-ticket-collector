import { rupees, type EncoreEvent } from '../../../services/api'
import { BookmarkIcon } from './Icons'

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** Admin-only actions, shown in the event's full view when the viewer is an admin. */
export interface AdminActions {
  onEdit: () => void
  onAddSeats: () => void
  onDelete: () => void
}

/** An event at a glance: picture, name, when, which city and the price. Opens the full view. */
export function EventCard({ event, onOpen }: { event: EncoreEvent; onOpen: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left transition-colors hover:border-zinc-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-signal"
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden">
          <img src={event.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
          {event.saved && (
            <span className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-signal text-white" title="Saved">
              <BookmarkIcon className="h-4 w-4 fill-current" />
              <span className="sr-only">Saved</span>
            </span>
          )}
          {event.soldOut && <span className="absolute left-3 top-3 rounded-md bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">Sold out</span>}
        </div>
        <span className="flex flex-1 flex-col p-4">
          <span className="font-bold text-white">{event.name}</span>
          <span className="mt-0.5 text-sm text-mute">{dateFormat.format(event.startsAt)}</span>
          <span className="mt-2 flex items-baseline justify-between gap-2 text-sm">
            <span className="text-mute">{event.venue.city}</span>
            <strong className="text-ink">{rupees(event.price)}</strong>
          </span>
        </span>
      </button>
    </li>
  )
}
