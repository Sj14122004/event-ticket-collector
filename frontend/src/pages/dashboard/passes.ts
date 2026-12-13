import type { Booking } from '../../services/api'

/** A booking as a ticket to show at the gate. */
export interface Pass {
  /** The pass code, which the QR code and barcode encode. */
  id: string
  bookingId: string
  title: string
  venue: string
  seat: string
  startsAt: Date
  doorsOpen: string
  gate: string
  perk?: string
  image: string
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const HOUR = 60 * 60 * 1000

export function toPass(booking: Booking): Pass {
  const { event } = booking
  return {
    id: booking.passCode,
    bookingId: booking.id,
    title: event.name,
    venue: `${event.venue.name}, ${event.venue.city}`,
    seat: `${booking.tickets} ${booking.tickets === 1 ? 'ticket' : 'tickets'}, general admission`,
    startsAt: event.startsAt,
    doorsOpen: timeFormat.format(new Date(event.startsAt.getTime() - HOUR)),
    gate: 'Main gate',
    perk: booking.promoCode ? `${booking.promoCode} saved you ₹${booking.discount}` : undefined,
    image: event.imageUrl ?? '/images/events/concert.webp',
  }
}

/** Confirmed bookings for events that haven't started, soonest first. */
export const upcomingPasses = (bookings: Booking[] = []) =>
  bookings
    .filter((booking) => booking.status === 'confirmed' && booking.event.startsAt.getTime() > Date.now())
    .sort((a, b) => a.event.startsAt.getTime() - b.event.startsAt.getTime())
    .map(toPass)

/** Cancelled bookings and events that have started. */
export const pastOrCancelled = (bookings: Booking[] = []) =>
  bookings.filter((booking) => booking.status === 'cancelled' || booking.event.startsAt.getTime() <= Date.now())
