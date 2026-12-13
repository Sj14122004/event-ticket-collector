import type { EventCategory } from '../events/eventTypes'

export type BookingStatus = 'confirmed' | 'cancelled'

export interface BookingView {
  id: string
  passCode: string
  tickets: number
  unitPrice: number
  discount: number
  totalPrice: number
  promoCode: string | null
  status: BookingStatus
  createdAt: Date
  cancelledAt: Date | null
  event: {
    id: string
    code: string
    name: string
    category: EventCategory
    startsAt: Date
    imageUrl: string | null
    venue: { name: string; area: string; city: string }
  }
}

export interface NewBooking {
  userId: string
  eventId: string
  tickets: number
  promo: { code: string; percentOff: number } | null
  passCode: string
}

export type BookOutcome = { kind: 'booked'; id: string } | { kind: 'not-found' } | { kind: 'started' } | { kind: 'sold-out' }
export type CancelOutcome = { kind: 'cancelled' } | { kind: 'not-found' } | { kind: 'started' } | { kind: 'already-cancelled' }

export interface BookingRepository {
  /** Takes the seats and records the booking in one transaction. */
  book(booking: NewBooking): Promise<BookOutcome>
  /** Only the owner's booking: anyone else's is "not found". */
  find(id: string, userId: string): Promise<BookingView | null>
  listForUser(userId: string): Promise<BookingView[]>
  /** Marks it cancelled and gives the seats back, in one transaction. */
  cancel(id: string, userId: string): Promise<CancelOutcome>
}
