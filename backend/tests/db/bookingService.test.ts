import { BookingService } from '../../src/modules/bookings/bookingService'
import { PgBookingRepository } from '../../src/modules/bookings/pgBookingRepository'
import { EventService } from '../../src/modules/events/eventService'
import { PgEventRepository } from '../../src/modules/events/pgEventRepository'
import { PgVenueRepository } from '../../src/modules/events/pgVenueRepository'
import {
  BookingAlreadyCancelledError,
  EventHasBookingsError,
  EventStartedError,
  NotFoundError,
  SoldOutError,
  ValidationError,
} from '../../src/shared/errors'
import { createPeople, eventInput, venueIn } from '../support/eventFixtures'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

describe('BookingService on PostgreSQL', () => {
  let db: TestDatabase
  let bookings: BookingService
  let events: EventService
  let people: Awaited<ReturnType<typeof createPeople>>
  let venue: string

  const addEvent = async (seats = 10, price = 1000) => (await events.create(people.admin, eventInput(venue, { code: undefined, seats, price }))).id

  /** An event that started an hour ago, put straight in the table (the service refuses past dates). */
  const addPastEvent = async () => {
    const { rows } = await db.pool.query<{ id: string }>(
      `INSERT INTO events (code, name, category, venue_id, starts_at, price, seats_total, seats_available)
       VALUES ('GONE', 'Yesterday Live', 'concert', $1, now() - interval '1 hour', 500, 10, 10) RETURNING id`,
      [venue],
    )
    return rows[0].id
  }

  const seatsLeft = async (eventId: string) => (await events.get(people.priya, eventId)).seatsAvailable

  beforeAll(async () => {
    db = await createTestDatabase()
    events = new EventService({ events: new PgEventRepository(db.pool), venues: new PgVenueRepository(db.pool) })
    bookings = new BookingService({ bookings: new PgBookingRepository(db.pool) })
  })
  beforeEach(async () => {
    await db.reset()
    people = await createPeople(db.pool)
    venue = await venueIn(db.pool, 'Mumbai')
  })
  afterAll(() => db.close())

  describe('booking tickets', () => {
    it('books tickets, takes the seats and gives a pass code', async () => {
      const eventId = await addEvent(10, 1000)

      const booking = await bookings.book(people.ravi, eventId, { tickets: 3 })

      expect(booking).toMatchObject({
        tickets: 3,
        unitPrice: 1000,
        discount: 0,
        totalPrice: 3000,
        status: 'confirmed',
        promoCode: null,
        cancelledAt: null,
        event: { id: eventId, name: 'Neon Tides Live', venue: { city: 'Mumbai' } },
      })
      expect(booking.passCode).toMatch(/^ENC-[A-Z0-9]{8}$/)
      expect(await seatsLeft(eventId)).toBe(7)
    })

    it('takes 20% off with the FLASH20 code, whatever its case', async () => {
      const eventId = await addEvent(10, 999)
      const booking = await bookings.book(people.ravi, eventId, { tickets: 2, promoCode: 'flash20' })
      expect(booking).toMatchObject({ promoCode: 'FLASH20', discount: 399.6, totalPrice: 1598.4 })
    })

    it('refuses an unknown promo code', async () => {
      const eventId = await addEvent()
      await expect(bookings.book(people.ravi, eventId, { tickets: 1, promoCode: 'FREE100' })).rejects.toThrow(ValidationError)
      expect(await seatsLeft(eventId)).toBe(10)
    })

    it('refuses more tickets than seats left, and takes none', async () => {
      const eventId = await addEvent(2)
      await expect(bookings.book(people.ravi, eventId, { tickets: 3 })).rejects.toThrow(SoldOutError)
      expect(await seatsLeft(eventId)).toBe(2)
    })

    it('refuses an event that has started', async () => {
      await expect(bookings.book(people.ravi, await addPastEvent(), { tickets: 1 })).rejects.toThrow(EventStartedError)
    })

    it('answers NotFound for an event that does not exist', async () => {
      await expect(bookings.book(people.ravi, '00000000-0000-4000-8000-000000000000', { tickets: 1 })).rejects.toThrow(NotFoundError)
      await expect(bookings.book(people.ravi, 'nope', { tickets: 1 })).rejects.toThrow(NotFoundError)
    })

    it('never sells more seats than there are, even when everyone books at once', async () => {
      const eventId = await addEvent(5)

      const results = await Promise.allSettled(Array.from({ length: 20 }, () => bookings.book(people.ravi, eventId, { tickets: 1 })))

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5)
      expect(results.filter((r) => r.status === 'rejected').every((r) => (r as PromiseRejectedResult).reason instanceof SoldOutError)).toBe(true)
      expect(await seatsLeft(eventId)).toBe(0)
    })
  })

  describe('my bookings', () => {
    it('lists only my own bookings', async () => {
      const eventId = await addEvent()
      const mine = await bookings.book(people.ravi, eventId, { tickets: 1 })
      await bookings.book(people.priya, eventId, { tickets: 2 })

      expect((await bookings.listMine(people.ravi)).map((b) => b.id)).toEqual([mine.id])
    })
  })

  describe('cancelling', () => {
    it('cancels my booking and gives the seats back', async () => {
      const eventId = await addEvent(10)
      const booking = await bookings.book(people.ravi, eventId, { tickets: 4 })

      const { booking: cancelled, refund } = await bookings.cancel(people.ravi, booking.id)
      expect(refund).toBeNull()

      expect(cancelled).toMatchObject({ id: booking.id, status: 'cancelled', cancelledAt: expect.any(Date) })
      expect(await seatsLeft(eventId)).toBe(10)
    })

    it('cancels only once', async () => {
      const eventId = await addEvent(10)
      const booking = await bookings.book(people.ravi, eventId, { tickets: 4 })
      await bookings.cancel(people.ravi, booking.id)

      await expect(bookings.cancel(people.ravi, booking.id)).rejects.toThrow(BookingAlreadyCancelledError)
      expect(await seatsLeft(eventId)).toBe(10)
    })

    it('hides other people’s bookings: cancelling one answers NotFound', async () => {
      const booking = await bookings.book(people.ravi, await addEvent(), { tickets: 1 })
      await expect(bookings.cancel(people.priya, booking.id)).rejects.toThrow(NotFoundError)
      await expect(bookings.cancel(people.admin, booking.id)).rejects.toThrow(NotFoundError)
    })

    it('refuses to cancel once the event has started', async () => {
      const eventId = await addEvent()
      const booking = await bookings.book(people.ravi, eventId, { tickets: 1 })
      await db.pool.query(`UPDATE events SET starts_at = now() - interval '1 minute' WHERE id = $1`, [eventId])

      await expect(bookings.cancel(people.ravi, booking.id)).rejects.toThrow(EventStartedError)
    })
  })

  describe('deleting a booked event', () => {
    it('refuses while it has confirmed bookings, and allows it once they are cancelled', async () => {
      const eventId = await addEvent()
      const booking = await bookings.book(people.ravi, eventId, { tickets: 1 })

      await expect(events.remove(people.admin, eventId)).rejects.toThrow(EventHasBookingsError)
      await bookings.cancel(people.ravi, booking.id)
      await events.remove(people.admin, eventId)
      await expect(events.get(people.priya, eventId)).rejects.toThrow(NotFoundError)
    })
  })
})
