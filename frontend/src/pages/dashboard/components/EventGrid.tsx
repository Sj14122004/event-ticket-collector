import { useState } from 'react'
import { deleteEvent, saveEvent, unsaveEvent, type Booking, type EncoreEvent } from '../../../services/api'
import { useDashboard } from '../dashboardContext'
import { BookDialog } from './BookDialog'
import { EventCard } from './EventCard'

interface EventGridProps {
  events: EncoreEvent[]
  /** After saving, unsaving, booking or deleting, with the event's new state (null when deleted). */
  onChange: (event: EncoreEvent, now: EncoreEvent | null) => void
}

/** Event cards with saving, booking and (for your own events) deleting. */
export function EventGrid({ events, onChange }: EventGridProps) {
  const { notify, refreshAfterBooking } = useDashboard()
  const [booking, setBooking] = useState<EncoreEvent | null>(null)

  async function toggleSave(event: EncoreEvent) {
    try {
      await (event.saved ? unsaveEvent(event.id) : saveEvent(event.id))
      onChange(event, { ...event, saved: !event.saved })
      notify(event.saved ? `Removed ${event.name} from Saved.` : `Saved ${event.name}.`)
    } catch (error) {
      notify((error as Error).message)
    }
  }

  async function remove(event: EncoreEvent) {
    if (!window.confirm(`Delete ${event.name}? This can’t be undone.`)) return
    try {
      await deleteEvent(event.id)
      onChange(event, null)
      notify(`Deleted ${event.name}.`)
    } catch (error) {
      notify((error as Error).message)
    }
  }

  function booked(event: EncoreEvent, done: Booking) {
    setBooking(null)
    const seatsAvailable = event.seatsAvailable - done.tickets
    onChange(event, { ...event, seatsAvailable, soldOut: seatsAvailable === 0 })
    refreshAfterBooking()
    notify(`Booked ${done.tickets} for ${event.name}. Pass ${done.passCode} is in Tickets.`)
  }

  return (
    <>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {events.map((event) => (
          <EventCard
            key={event.id}
            event={event}
            onBook={() => setBooking(event)}
            onToggleSave={() => toggleSave(event)}
            onDelete={event.isMine ? () => remove(event) : undefined}
          />
        ))}
      </ul>
      {booking && <BookDialog event={booking} onClose={() => setBooking(null)} onBooked={(done) => booked(booking, done)} />}
    </>
  )
}

