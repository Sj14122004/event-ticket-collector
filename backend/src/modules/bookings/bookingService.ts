import { randomInt } from 'node:crypto'
import { BookingAlreadyCancelledError, EventStartedError, NotFoundError, PaymentRequiredError, PaymentsOffError, SoldOutError, ValidationError } from '../../shared/errors'
import type { Actor } from '../events/eventTypes'
import { silentNotifier, type Notifier } from '../notifications/notifier'
import type { EmailSender } from '../auth/emailSender'
import type { PaymentGateway } from '../payments/paymentGateway'
import type { BookingRepository, BookingView, BookOutcome, NewBooking } from './bookingTypes'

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
  /** Card payments. Without them, booking confirms straight away. */
  payments?: PaymentGateway
  /** The frontend's address, for Stripe's return links. */
  appUrl?: string
  /** The buyer's name and email: filled in on the payment page, and used for cancellation emails. */
  contactOf?: (userId: string) => Promise<{ name: string; email: string } | undefined>
  emails?: EmailSender
  now?: () => Date
}

/** Stripe only accepts payment pages that stay open at least 30 minutes. */
const CHECKOUT_OPEN_MS = 31 * 60 * 1000
/** Seats stay held a little longer than the payment page, so a payment made at the last second still finds them. */
const HOLD_MS = CHECKOUT_OPEN_MS + 5 * 60 * 1000

/** What people are told about refunds: Stripe returns money to the original payment method in 5 to 10 business days. */
export const REFUND_WITHIN_DAYS = 7

type TicketRequest = { tickets: number; promoCode?: string }
export type CancelResult = { booking: BookingView; refund: { amount: number; withinDays: number } | null }

const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const showTime = (date: Date) =>
  date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })
export type CheckoutResult = { bookingId: string; checkoutUrl: string } | { booking: BookingView }

const ticketsText = (tickets: number) => `${tickets} ${tickets === 1 ? 'ticket' : 'tickets'}`

/** Booking and cancelling tickets. People only ever see their own bookings. */
export class BookingService {
  private readonly deps: BookingServiceDependencies

  constructor(deps: BookingServiceDependencies) {
    this.deps = deps
  }

  get paymentsEnabled(): boolean {
    return this.deps.payments !== undefined
  }

  /** Books straight away. Only while payments are off: otherwise tickets go through checkout(). */
  async book(actor: Actor, eventId: string, request: TicketRequest): Promise<BookingView> {
    if (this.deps.payments) throw new PaymentRequiredError()
    const id = await this.reserve(actor, eventId, request)
    const booking = await this.requireOwnBooking(actor, id)
    await this.notifyBooked(actor.id, booking)
    return booking
  }

  /**
   * Holds the seats as a pending booking and opens a Stripe payment page for the total.
   * Free bookings are confirmed at once, with no payment page.
   */
  async checkout(actor: Actor, eventId: string, request: TicketRequest): Promise<CheckoutResult> {
    const payments = this.deps.payments
    if (!payments) throw new PaymentsOffError()

    const now = this.now()
    const id = await this.reserve(actor, eventId, request, new Date(now.getTime() + HOLD_MS))
    const booking = await this.requireOwnBooking(actor, id)
    const amountPaise = Math.round(booking.totalPrice * 100)
    if (amountPaise === 0) return { booking: await this.confirmPaid(id) ?? booking }

    try {
      const appUrl = (this.deps.appUrl ?? '').replace(/\/+$/, '')
      const discount = booking.promoCode ? ` (${booking.promoCode}, ${PROMO_CODES[booking.promoCode]}% off)` : ''
      const { sessionId, url } = await payments.createCheckout({
        bookingId: id,
        description: `${ticketsText(booking.tickets)} for ${booking.event.name}${discount}`,
        amountPaise,
        currency: 'inr',
        customerEmail: (await this.deps.contactOf?.(actor.id))?.email,
        successUrl: `${appUrl}/dashboard/tickets?paid=${id}`,
        cancelUrl: `${appUrl}/dashboard/discover?unpaid=${id}`,
        expiresAt: new Date(now.getTime() + CHECKOUT_OPEN_MS),
      })
      await this.deps.bookings.attachPaymentSession(id, sessionId)
      return { bookingId: id, checkoutUrl: url }
    } catch (error) {
      // No payment page, so don't keep the seats.
      await this.deps.bookings.releaseHold(id)
      throw error
    }
  }

  /** The buyer is back from Stripe: asks Stripe how the payment went, in case the webhook hasn't arrived yet. */
  async syncPayment(actor: Actor, bookingId: string): Promise<BookingView> {
    const payment = await this.deps.bookings.paymentOf(bookingId, actor.id)
    if (!payment) throw new NotFoundError('That booking was not found.')
    if (payment.status === 'pending' && payment.sessionId && this.deps.payments) {
      const status = await this.deps.payments.checkoutStatus(payment.sessionId)
      if (status === 'paid') await this.confirmPaid(bookingId)
      if (status === 'expired') await this.deps.bookings.releaseHold(bookingId)
    }
    return this.requireOwnBooking(actor, bookingId)
  }

  /** The buyer left Stripe without paying: close the payment page and give the seats back now. */
  async abandonPayment(actor: Actor, bookingId: string): Promise<void> {
    const payment = await this.deps.bookings.paymentOf(bookingId, actor.id)
    if (!payment) throw new NotFoundError('That booking was not found.')
    if (payment.status !== 'pending') return
    if (payment.sessionId && this.deps.payments) {
      // They may have paid after all (e.g. in another tab): then confirm instead.
      if ((await this.deps.payments.checkoutStatus(payment.sessionId)) === 'paid') {
        await this.confirmPaid(bookingId)
        return
      }
      await this.deps.payments.expireCheckout(payment.sessionId)
    }
    await this.deps.bookings.releaseHold(bookingId)
  }

  /** A signed event from Stripe: confirms paid bookings and releases expired holds. */
  async handlePaymentWebhook(rawBody: Buffer, signature: string): Promise<void> {
    const payments = this.deps.payments
    if (!payments) throw new PaymentsOffError()
    const event = payments.readWebhook(rawBody, signature)
    if (!event) return
    if (event.kind === 'paid') await this.confirmPaid(event.bookingId)
    else await this.deps.bookings.releaseHold(event.bookingId)
  }

  listMine(actor: Actor): Promise<BookingView[]> {
    return this.deps.bookings.listForUser(actor.id)
  }

  /** Cancels a confirmed booking: seats go back on sale, a paid booking is refunded, and the buyer is told. */
  async cancel(actor: Actor, bookingId: string): Promise<CancelResult> {
    const outcome = await this.deps.bookings.cancel(bookingId, actor.id)
    switch (outcome.kind) {
      case 'not-found':
        throw new NotFoundError('That booking was not found.')
      case 'already-cancelled':
        throw new BookingAlreadyCancelledError()
      case 'started':
        throw new EventStartedError()
      case 'cancelled':
        break
    }
    const booking = await this.requireOwnBooking(actor, bookingId)
    const refund = await this.refundPayment(actor, booking)
    const refundLine = refund ? `Your refund of ${rupees(refund.amount)} will reach your original payment method within ${refund.withinDays} days.` : ''

    await this.notifier.notify(actor.id, {
      kind: 'booking_cancelled',
      title: `Booking cancelled: ${booking.event.name}`,
      body: `Your ${ticketsText(booking.tickets)} went back on sale.${refundLine ? ` ${refundLine}` : ''}`,
      link: '/dashboard/tickets',
    })
    await this.emailCancellation(actor, booking, refundLine)
    return { booking, refund }
  }

  /** Refunds a booking that was paid through Stripe; null when nothing was paid. */
  private async refundPayment(actor: Actor, booking: BookingView): Promise<CancelResult['refund']> {
    const payment = await this.deps.bookings.paymentOf(booking.id, actor.id)
    if (!payment?.sessionId || !this.deps.payments || booking.totalPrice <= 0) return null
    try {
      await this.deps.payments.refund(payment.sessionId)
    } catch (error) {
      // The booking stays cancelled; the refund can be made by hand in the Stripe dashboard.
      console.error(`Refund for booking ${booking.id} (checkout ${payment.sessionId}) failed: refund it from the Stripe dashboard.`, error)
    }
    return { amount: booking.totalPrice, withinDays: REFUND_WITHIN_DAYS }
  }

  /** Best effort: a mail problem never undoes the cancellation. */
  private async emailCancellation(actor: Actor, booking: BookingView, refundLine: string): Promise<void> {
    const contact = await this.deps.contactOf?.(actor.id)
    if (!contact || !this.deps.emails) return
    const firstName = contact.name.trim().split(/\s+/)[0]
    const lines = [
      `Hi ${firstName},`,
      '',
      `Your booking for ${ticketsText(booking.tickets)} to ${booking.event.name} on ${showTime(booking.event.startsAt)} at ${booking.event.venue.name}, ${booking.event.venue.city} is cancelled, and the seats are back on sale.`,
      ...(refundLine ? ['', refundLine] : []),
      '',
      'Encore',
    ]
    try {
      await this.deps.emails.send({ to: contact.email, subject: `Your booking for ${booking.event.name} is cancelled`, text: lines.join('\n') })
    } catch (error) {
      console.error(`Could not email the cancellation of booking ${booking.id}`, error)
    }
  }

  /** Takes the seats (holding them until `holdUntil`, if given) and returns the new booking's id. */
  private async reserve(actor: Actor, eventId: string, { tickets, promoCode }: TicketRequest, holdUntil?: Date): Promise<string> {
    const code = promoCode?.trim().toUpperCase()
    const percentOff = code ? PROMO_CODES[code] : undefined
    if (code && percentOff === undefined) throw new ValidationError({ promoCode: 'That promo code isn’t valid.' })

    const booking: NewBooking = {
      userId: actor.id,
      eventId,
      tickets,
      promo: code && percentOff !== undefined ? { code, percentOff } : null,
      passCode: makePassCode(),
      holdUntil,
    }
    const outcome: BookOutcome = await this.deps.bookings.book(booking)
    switch (outcome.kind) {
      case 'not-found':
        throw new NotFoundError('That event was not found.')
      case 'started':
        throw new EventStartedError()
      case 'sold-out':
        throw new SoldOutError()
      case 'booked':
        return outcome.id
    }
  }

  /** Confirms a paid hold and tells the buyer; returns the booking, or null if it wasn't pending. */
  private async confirmPaid(bookingId: string): Promise<BookingView | null> {
    const result = await this.deps.bookings.confirmPayment(bookingId)
    if (result.kind === 'unchanged') {
      if (result.status === 'expired') {
        console.warn(`Payment received for booking ${bookingId} after its hold expired: refund it from the Stripe dashboard.`)
      }
      return null
    }
    const booking = await this.requireOwnBooking({ id: result.userId, role: 'user' }, bookingId)
    await this.notifyBooked(result.userId, booking)
    return booking
  }

  private async notifyBooked(userId: string, booking: BookingView): Promise<void> {
    await this.notifier.notify(userId, {
      kind: 'booking_confirmed',
      title: `You’re going to ${booking.event.name}`,
      body: `${ticketsText(booking.tickets)} booked. Your pass code is ${booking.passCode}.`,
      link: '/dashboard/tickets',
    })
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date()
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
