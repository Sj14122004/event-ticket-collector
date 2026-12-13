import { randomInt } from 'node:crypto'
import { BookingAlreadyCancelledError, EventStartedError, NotFoundError, SoldOutError, ValidationError } from '../../shared/errors'
import type { Actor } from '../events/eventTypes'
import { silentNotifier, type Notifier } from '../notifications/notifier'
import type { BookingRepository, BookingView } from './bookingTypes'

/** Codes people can enter at checkout, and the percentage each takes off. */
export const PROMO_CODES: Record<string, number> = { FLASH20: 20 }

export const MAX_TICKETS_PER_BOOKING = 10

const PASS_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** "ENC-" and 8 characters that can't be mistaken for each other (no 0/O, 1/I). */
function makePassCode(): string {
  let code = ''
  for (let i = 0; i < 8; i++) code += PASS_ALPHABET[randomInt(PASS_ALPHABET.length)]
  return `ENC-${code}`
}

export interface BookingServiceDependencies {
  bookings: BookingRepository
  notifier?: Notifier
}

const ticketsText = (tickets: number) => `${tickets} ${tickets === 1 ? 'ticket' : 'tickets'}`

/** Booking and cancelling tickets. People only ever see their own bookings. */
export class BookingService {
  private readonly deps: BookingServiceDependencies

  constructor(deps: BookingServiceDependencies) {
    this.deps = deps
  }

  async book(actor: Actor, eventId: string, { tickets, promoCode }: { tickets: number; promoCode?: string }): Promise<BookingView> {
    const code = promoCode?.trim().toUpperCase()
    const percentOff = code ? PROMO_CODES[code] : undefined
    if (code && percentOff === undefined) throw new ValidationError({ promoCode: 'That promo code isn’t valid.' })

    const outcome = await this.deps.bookings.book({
      userId: actor.id,
      eventId,
      tickets,
      promo: code && percentOff !== undefined ? { code, percentOff } : null,
      passCode: makePassCode(),
    })
    switch (outcome.kind) {
      case 'not-found':
        throw new NotFoundError('That event was not found.')
      case 'started':
        throw new EventStartedError()
      case 'sold-out':
        throw new SoldOutError()
      case 'booked': {
        const booking = await this.requireOwnBooking(actor, outcome.id)
        await this.notifier.notify(actor.id, {
          kind: 'booking_confirmed',
          title: `You’re going to ${booking.event.name}`,
          body: `${ticketsText(booking.tickets)} booked. Your pass code is ${booking.passCode}.`,
          link: '/dashboard/tickets',
        })
        return booking
      }
    }
  }

  listMine(actor: Actor): Promise<BookingView[]> {
    return this.deps.bookings.listForUser(actor.id)
  }

  async cancel(actor: Actor, bookingId: string): Promise<BookingView> {
    const outcome = await this.deps.bookings.cancel(bookingId, actor.id)
    switch (outcome.kind) {
      case 'not-found':
        throw new NotFoundError('That booking was not found.')
      case 'already-cancelled':
        throw new BookingAlreadyCancelledError()
      case 'started':
        throw new EventStartedError()
      case 'cancelled': {
        const booking = await this.requireOwnBooking(actor, bookingId)
        await this.notifier.notify(actor.id, {
          kind: 'booking_cancelled',
          title: `Booking cancelled: ${booking.event.name}`,
          body: `Your ${ticketsText(booking.tickets)} went back on sale.`,
          link: '/dashboard/tickets',
        })
        return booking
      }
    }
  }

  private get notifier(): Notifier {
    return this.deps.notifier ?? silentNotifier
  }

  private async requireOwnBooking(actor: Actor, id: string): Promise<BookingView> {
    const booking = await this.deps.bookings.find(id, actor.id)
    if (!booking) throw new NotFoundError('That booking was not found.')
    return booking
  }
}
