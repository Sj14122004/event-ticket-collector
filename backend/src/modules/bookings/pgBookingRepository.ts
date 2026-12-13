import type { Pool, PoolClient } from 'pg'
import { isUuid } from '../auth/postgres/postgresHelpers'
import type { EventCategory } from '../events/eventTypes'
import type { BookingRepository, BookingStatus, BookingView, BookOutcome, CancelOutcome, NewBooking } from './bookingTypes'

interface BookingRow {
  id: string
  pass_code: string
  tickets: number
  unit_price: string
  discount: string
  total_price: string
  promo_code: string | null
  status: BookingStatus
  created_at: Date
  cancelled_at: Date | null
  event_id: string
  event_code: string
  event_name: string
  event_category: EventCategory
  event_starts_at: Date
  event_image_url: string | null
  venue_name: string
  venue_area: string
  venue_city: string
}

const SELECT = `
  SELECT b.id, b.pass_code, b.tickets, b.unit_price, b.discount, b.total_price, b.promo_code, b.status, b.created_at, b.cancelled_at,
         e.id AS event_id, e.code AS event_code, e.name AS event_name, e.category AS event_category, e.starts_at AS event_starts_at,
         e.image_url AS event_image_url, v.name AS venue_name, v.area AS venue_area, v.city AS venue_city
  FROM bookings b JOIN events e ON e.id = b.event_id JOIN venues v ON v.id = e.venue_id`

const toView = (row: BookingRow): BookingView => ({
  id: row.id,
  passCode: row.pass_code,
  tickets: row.tickets,
  unitPrice: Number(row.unit_price),
  discount: Number(row.discount),
  totalPrice: Number(row.total_price),
  promoCode: row.promo_code,
  status: row.status,
  createdAt: row.created_at,
  cancelledAt: row.cancelled_at,
  event: {
    id: row.event_id,
    code: row.event_code,
    name: row.event_name,
    category: row.event_category,
    startsAt: row.event_starts_at,
    imageUrl: row.event_image_url,
    venue: { name: row.venue_name, area: row.venue_area, city: row.venue_city },
  },
})

/** Money in whole paise, so 20% of ₹999 × 2 is exactly ₹399.60. */
const toPaise = (rupees: number) => Math.round(rupees * 100)

export class PgBookingRepository implements BookingRepository {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async book({ userId, eventId, tickets, promo, passCode, holdUntil }: NewBooking): Promise<BookOutcome> {
    if (!isUuid(eventId)) return { kind: 'not-found' }
    return this.inTransaction(async (client) => {
      // The row lock queues concurrent bookings for this event, so seats can't be oversold.
      const { rows } = await client.query<{ price: string; started: boolean; seats_available: number }>(
        'SELECT price, starts_at <= now() AS started, seats_available FROM events WHERE id = $1 FOR UPDATE',
        [eventId],
      )
      const event = rows[0]
      if (!event) return { kind: 'not-found' }
      const seatsAvailable = event.seats_available + (await this.releaseLapsedHolds(client, eventId))
      if (event.started) return { kind: 'started' }
      if (seatsAvailable < tickets) return { kind: 'sold-out' }

      const unit = toPaise(Number(event.price))
      const discount = promo ? Math.round((unit * tickets * promo.percentOff) / 100) : 0
      const total = unit * tickets - discount
      await client.query('UPDATE events SET seats_available = seats_available - $2 WHERE id = $1', [eventId, tickets])
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO bookings (user_id, event_id, tickets, unit_price, discount, total_price, promo_code, pass_code, status, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [userId, eventId, tickets, unit / 100, discount / 100, total / 100, promo?.code ?? null, passCode, holdUntil ? 'pending' : 'confirmed', holdUntil ?? null],
      )
      return { kind: 'booked', id: inserted.rows[0].id }
    })
  }

  async find(id: string, userId: string): Promise<BookingView | null> {
    if (!isUuid(id)) return null
    const { rows } = await this.pool.query<BookingRow>(`${SELECT} WHERE b.id = $1 AND b.user_id = $2`, [id, userId])
    return rows[0] ? toView(rows[0]) : null
  }

  async listForUser(userId: string): Promise<BookingView[]> {
    // Unpaid holds aren't tickets yet, so they aren't listed.
    const { rows } = await this.pool.query<BookingRow>(
      `${SELECT} WHERE b.user_id = $1 AND b.status IN ('confirmed', 'cancelled') ORDER BY e.starts_at, b.created_at`,
      [userId],
    )
    return rows.map(toView)
  }

  async cancel(id: string, userId: string): Promise<CancelOutcome> {
    if (!isUuid(id)) return { kind: 'not-found' }
    return this.inTransaction(async (client) => {
      const { rows } = await client.query<{ status: BookingStatus; started: boolean; tickets: number; event_id: string }>(
        `SELECT b.status, e.starts_at <= now() AS started, b.tickets, b.event_id
         FROM bookings b JOIN events e ON e.id = b.event_id
         WHERE b.id = $1 AND b.user_id = $2 FOR UPDATE OF b, e`,
        [id, userId],
      )
      const booking = rows[0]
      if (!booking || booking.status === 'pending' || booking.status === 'expired') return { kind: 'not-found' }
      if (booking.status === 'cancelled') return { kind: 'already-cancelled' }
      if (booking.started) return { kind: 'started' }

      await client.query(`UPDATE bookings SET status = 'cancelled', cancelled_at = now() WHERE id = $1`, [id])
      await client.query('UPDATE events SET seats_available = seats_available + $2 WHERE id = $1', [booking.event_id, booking.tickets])
      return { kind: 'cancelled' }
    })
  }

  async attachPaymentSession(id: string, sessionId: string): Promise<void> {
    await this.pool.query('UPDATE bookings SET payment_session_id = $2 WHERE id = $1', [id, sessionId])
  }

  async paymentOf(id: string, userId: string): Promise<{ status: BookingStatus; sessionId: string | null } | null> {
    if (!isUuid(id)) return null
    const { rows } = await this.pool.query<{ status: BookingStatus; payment_session_id: string | null }>(
      'SELECT status, payment_session_id FROM bookings WHERE id = $1 AND user_id = $2',
      [id, userId],
    )
    return rows[0] ? { status: rows[0].status, sessionId: rows[0].payment_session_id } : null
  }

  async confirmPayment(id: string): Promise<{ kind: 'confirmed'; userId: string } | { kind: 'unchanged'; status: BookingStatus | null }> {
    if (!isUuid(id)) return { kind: 'unchanged', status: null }
    const { rows } = await this.pool.query<{ user_id: string }>(
      `UPDATE bookings SET status = 'confirmed', expires_at = NULL WHERE id = $1 AND status = 'pending' RETURNING user_id`,
      [id],
    )
    if (rows[0]) return { kind: 'confirmed', userId: rows[0].user_id }
    const current = await this.pool.query<{ status: BookingStatus }>('SELECT status FROM bookings WHERE id = $1', [id])
    return { kind: 'unchanged', status: current.rows[0]?.status ?? null }
  }

  async releaseHold(id: string): Promise<boolean> {
    if (!isUuid(id)) return false
    return this.inTransaction(async (client) => {
      // Lock the event before the booking, in the same order as book(), so the two can't deadlock.
      await client.query('SELECT 1 FROM events WHERE id = (SELECT event_id FROM bookings WHERE id = $1) FOR UPDATE', [id])
      const { rows } = await client.query<{ event_id: string; tickets: number }>(
        `UPDATE bookings SET status = 'expired', expires_at = NULL WHERE id = $1 AND status = 'pending' RETURNING event_id, tickets`,
        [id],
      )
      if (!rows[0]) return false
      await client.query('UPDATE events SET seats_available = seats_available + $2 WHERE id = $1', [rows[0].event_id, rows[0].tickets])
      return true
    })
  }

  /** Gives back the seats of holds on this event whose time ran out, returning how many. Call with the event row locked. */
  private async releaseLapsedHolds(client: PoolClient, eventId: string): Promise<number> {
    const { rows } = await client.query<{ tickets: string | null }>(
      `WITH lapsed AS (
         UPDATE bookings SET status = 'expired', expires_at = NULL
         WHERE event_id = $1 AND status = 'pending' AND expires_at <= now() RETURNING tickets
       ) SELECT sum(tickets) AS tickets FROM lapsed`,
      [eventId],
    )
    const seats = Number(rows[0]?.tickets ?? 0)
    if (seats > 0) await client.query('UPDATE events SET seats_available = seats_available + $2 WHERE id = $1', [eventId, seats])
    return seats
  }

  private async inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const result = await work(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }
}
