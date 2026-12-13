import type { EventCategory } from '../events/eventTypes'

/** pending: seats held while the buyer pays; expired: the hold ran out or the payment was abandoned. */
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'expired'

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
  /** Hold the seats as a pending booking until then, waiting for payment. Without it the booking is confirmed at once. */
  holdUntil?: Date
}

export type BookOutcome = { kind: 'booked'; id: string } | { kind: 'not-found' } | { kind: 'started' } | { kind: 'sold-out' }
export type CancelOutcome = { kind: 'cancelled' } | { kind: 'not-found' } | { kind: 'started' } | { kind: 'already-cancelled' }

export interface BookingRepository {
  /** Takes the seats and records the booking in one transaction. */
  book(booking: NewBooking): Promise<BookOutcome>
  /** Only the owner's booking: anyone else's is "not found". */
  find(id: string, userId: string): Promise<BookingView | null>
  listForUser(userId: string): Promise<BookingView[]>
  /** Marks a confirmed booking cancelled and gives the seats back, in one transaction. */
  cancel(id: string, userId: string): Promise<CancelOutcome>
  attachPaymentSession(id: string, sessionId: string): Promise<void>
  /** The owner's booking status and its payment session, or null if it isn't theirs. */
  paymentOf(id: string, userId: string): Promise<{ status: BookingStatus; sessionId: string | null } | null>
  /** Pending -> confirmed. Anything else (already confirmed, expired, unknown) changes nothing. */
  confirmPayment(id: string): Promise<{ kind: 'confirmed'; userId: string } | { kind: 'unchanged'; status: BookingStatus | null }>
  /** Pending -> expired, giving the seats back. Returns false if it wasn't pending. */
  releaseHold(id: string): Promise<boolean>
}
