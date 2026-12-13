import { rupees, type EncoreEvent } from '../../../services/api'
import type { AdminActions } from './EventCard'
import { Dialog } from './Dialog'
import { BookmarkIcon } from './Icons'
import { PillButton } from './Panel'
import { Reviews } from './Reviews'

const longDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })

interface EventDetailsProps {
  event: EncoreEvent
  /** It has already started, so can't be booked. */
  started: boolean
  onClose: () => void
  onBook: () => void
  onToggleSave: () => void
  admin?: AdminActions
}

/** Everything about one event: when and where, the description, price and seats, Save and Book, admin actions, and reviews. */
export function EventDetails({ event, started, onClose, onBook, onToggleSave, admin }: EventDetailsProps) {
  const fewLeft = !event.soldOut && event.seatsAvailable <= 20
  return (
    <Dialog title={event.name} onClose={onClose} size="lg">
      <img src={event.imageUrl} alt="" className="aspect-[16/9] w-full rounded-xl object-cover" />

      <p className="mt-4 text-xs font-semibold capitalize text-signal">{event.category}</p>
      <p className="mt-1 text-sm text-ink">{longDate.format(event.startsAt)}</p>
      <p className="text-sm text-mute">
        {event.venue.name}, {event.venue.area}, {event.venue.city}
      </p>
      {event.description && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-zinc-300">{event.description}</p>}

      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl sm:grid-cols-3 border border-line p-3 text-sm">
        <div>
          <dt className="text-xs text-mute">Price</dt>
          <dd className="font-semibold text-ink">{rupees(event.price)}</dd>
        </div>
        <div>
          <dt className="text-xs text-mute">Seats left</dt>
          <dd className={`font-semibold ${event.soldOut || fewLeft ? 'text-signal' : 'text-ink'}`}>
            {event.soldOut ? 'Sold out' : `${event.seatsAvailable} of ${event.seatsTotal}`}
          </dd>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <dt className="text-xs text-mute">Event code</dt>
          <dd className="break-words font-semibold text-ink">{event.code}</dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap gap-2">
        <PillButton tone="red" disabled={event.soldOut || started} onClick={onBook}>
          {started ? 'Started' : event.soldOut ? 'Sold out' : 'Book tickets'}
        </PillButton>
        <PillButton onClick={onToggleSave} aria-pressed={event.saved}>
          <BookmarkIcon className={`h-4 w-4 ${event.saved ? 'fill-current text-signal' : ''}`} />
          {event.saved ? 'Saved' : 'Save'}
        </PillButton>
      </div>

      {admin && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3" role="group" aria-label={`Admin actions for ${event.name}`}>
          <PillButton onClick={admin.onEdit}>Edit</PillButton>
          <PillButton onClick={admin.onAddSeats}>Add seats</PillButton>
          <PillButton onClick={admin.onDelete}>Delete</PillButton>
        </div>
      )}

      <Reviews kind="events" id={event.id} />
    </Dialog>
  )
}
