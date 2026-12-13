import { rupees, type EncoreEvent } from '../../../services/api'
import { BookmarkIcon } from './Icons'
import { PillButton } from './Panel'

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** Admin-only actions, shown on every card when the viewer is an admin. */
export interface AdminActions {
  onEdit: () => void
  onAddSeats: () => void
  onDelete: () => void
}

interface EventCardProps {
  event: EncoreEvent
  /** It has already started, so can't be booked. */
  started: boolean
  onBook: () => void
  onToggleSave: () => void
  admin?: AdminActions
}

/** An event to browse: picture, when and where, price, seats left, Save and Book (and, for admins, Edit, Add seats and Delete). */
export function EventCard({ event, started, onBook, onToggleSave, admin }: EventCardProps) {
  const fewLeft = !event.soldOut && event.seatsAvailable <= 20
  return (
    <li className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="relative aspect-[16/9] overflow-hidden">
        <img src={event.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
        <button
          type="button"
          onClick={onToggleSave}
          aria-pressed={event.saved}
          aria-label={event.saved ? `Remove ${event.name} from Saved` : `Save ${event.name}`}
          className={`absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full border backdrop-blur ${event.saved ? 'border-signal bg-signal text-white' : 'border-white/30 bg-black/50 text-white hover:bg-black/70'}`}
        >
          <BookmarkIcon className={`h-4 w-4 ${event.saved ? 'fill-current' : ''}`} />
        </button>
        {event.isMine && <span className="absolute left-3 top-3 rounded-md bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">Added by you</span>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs font-semibold capitalize text-signal">{event.category}</p>
        <h3 className="mt-1 font-bold text-white">{event.name}</h3>
        <p className="mt-0.5 text-sm text-mute">{dateFormat.format(event.startsAt)}</p>
        <p className="text-sm text-mute">
          {event.venue.name}, {event.venue.area}, {event.venue.city}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          <span className="text-sm">
            <strong className="text-ink">{rupees(event.price)}</strong>
            <span className={`block text-xs ${event.soldOut || fewLeft ? 'font-semibold text-signal' : 'text-zinc-500'}`}>
              {event.soldOut ? 'Sold out' : `${event.seatsAvailable} seats left`}
            </span>
          </span>
          <PillButton tone="red" disabled={event.soldOut || started} onClick={onBook}>
            {started ? 'Started' : event.soldOut ? 'Sold out' : 'Book'}
          </PillButton>
        </div>
        {admin && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3" role="group" aria-label={`Admin actions for ${event.name}`}>
            <PillButton onClick={admin.onEdit} aria-label={`Edit ${event.name}`}>
              Edit
            </PillButton>
            <PillButton onClick={admin.onAddSeats} aria-label={`Add seats to ${event.name}`}>
              Add seats
            </PillButton>
            <PillButton onClick={admin.onDelete} aria-label={`Delete ${event.name}`}>
              Delete
            </PillButton>
          </div>
        )}
      </div>
    </li>
  )
}
