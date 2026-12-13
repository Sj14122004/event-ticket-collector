import type { Pool } from 'pg'
import { EventCodeTakenError } from '../../shared/errors'
import { isUuid, UNIQUE_VIOLATION } from '../auth/postgres/postgresHelpers'
import type { EventCategory, EventChanges, EventRecord, EventRepository, EventSearch, NewEventRow } from './eventTypes'

interface EventRow {
  id: string
  code: string
  name: string
  description: string
  category: EventCategory
  starts_at: Date
  price: string
  seats_total: number
  seats_available: number
  image_url: string | null
  created_by: string | null
  venue_id: string
  venue_name: string
  venue_area: string
  venue_city: string
  venue_latitude: number
  venue_longitude: number
  saved: boolean
}

/** $1 is always the viewer, for the "saved" flag. */
const SELECT = `
  SELECT e.id, e.code, e.name, e.description, e.category, e.starts_at, e.price, e.seats_total, e.seats_available,
         e.image_url, e.created_by, v.id AS venue_id, v.name AS venue_name, v.area AS venue_area, v.city AS venue_city,
         v.latitude AS venue_latitude, v.longitude AS venue_longitude,
         EXISTS (SELECT 1 FROM saved_events s WHERE s.event_id = e.id AND s.user_id::text = $1) AS saved
  FROM events e JOIN venues v ON v.id = e.venue_id`

const toRecord = (row: EventRow): EventRecord => ({
  id: row.id,
  code: row.code,
  name: row.name,
  description: row.description,
  category: row.category,
  startsAt: row.starts_at,
  price: Number(row.price),
  seatsTotal: row.seats_total,
  seatsAvailable: row.seats_available,
  imageUrl: row.image_url,
  createdBy: row.created_by,
  venue: { id: row.venue_id, name: row.venue_name, area: row.venue_area, city: row.venue_city, latitude: row.venue_latitude, longitude: row.venue_longitude },
  saved: row.saved,
})

const COLUMN_FOR: Record<keyof EventChanges, string> = {
  code: 'code',
  name: 'name',
  description: 'description',
  category: 'category',
  venueId: 'venue_id',
  startsAt: 'starts_at',
  price: 'price',
  imageUrl: 'image_url',
}

async function rejectingTakenCodes<T>(query: Promise<T>): Promise<T> {
  try {
    return await query
  } catch (error) {
    if ((error as { code?: string }).code === UNIQUE_VIOLATION) throw new EventCodeTakenError()
    throw error
  }
}

export class PgEventRepository implements EventRepository {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async insert(event: NewEventRow): Promise<string> {
    const { rows } = await rejectingTakenCodes(
      this.pool.query<{ id: string }>(
        `INSERT INTO events (code, name, description, category, venue_id, starts_at, price, seats_total, seats_available, image_url, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $9, $10) RETURNING id`,
        [event.code, event.name, event.description, event.category, event.venueId, event.startsAt, event.price, event.seats, event.imageUrl, event.createdBy],
      ),
    )
    return rows[0].id
  }

  async find(id: string, viewerId: string): Promise<EventRecord | null> {
    if (!isUuid(id)) return null
    const { rows } = await this.pool.query<EventRow>(`${SELECT} WHERE e.id = $2`, [viewerId, id])
    return rows[0] ? toRecord(rows[0]) : null
  }

  async search(filters: EventSearch & { after: Date }, viewerId: string): Promise<EventRecord[]> {
    const params: unknown[] = [viewerId, filters.after]
    const where = ['e.starts_at > $2']
    const add = (sql: (n: string) => string, value: unknown) => {
      params.push(value)
      where.push(sql(`$${params.length}`))
    }
    const like = (text: string) => `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`

    if (filters.q) add((n) => `(e.name ILIKE ${n} OR v.name ILIKE ${n})`, like(filters.q))
    if (filters.venue) add((n) => `v.name ILIKE ${n}`, like(filters.venue))
    if (filters.category) add((n) => `e.category = ${n}`, filters.category)
    if (filters.city) add((n) => `lower(v.city) = lower(${n})`, filters.city)
    if (filters.from) add((n) => `e.starts_at >= ${n}`, filters.from)
    if (filters.to) add((n) => `e.starts_at <= ${n}`, filters.to)
    if (filters.minPrice !== undefined) add((n) => `e.price >= ${n}`, filters.minPrice)
    if (filters.maxPrice !== undefined) add((n) => `e.price <= ${n}`, filters.maxPrice)

    const { rows } = await this.pool.query<EventRow>(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY e.starts_at, e.name LIMIT 200`, params)
    return rows.map(toRecord)
  }

  async update(id: string, changes: EventChanges): Promise<void> {
    const entries = Object.entries(changes).filter(([, value]) => value !== undefined) as [keyof EventChanges, unknown][]
    if (entries.length === 0) return
    const sets = entries.map(([key], index) => `${COLUMN_FOR[key]} = $${index + 2}`)
    await rejectingTakenCodes(this.pool.query(`UPDATE events SET ${sets.join(', ')} WHERE id = $1`, [id, ...entries.map(([, value]) => value)]))
  }

  async addSeats(id: string, seats: number): Promise<void> {
    await this.pool.query('UPDATE events SET seats_total = seats_total + $2, seats_available = seats_available + $2 WHERE id = $1', [id, seats])
  }

  async save(eventId: string, userId: string): Promise<void> {
    await this.pool.query('INSERT INTO saved_events (user_id, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, eventId])
  }

  async unsave(eventId: string, userId: string): Promise<void> {
    await this.pool.query('DELETE FROM saved_events WHERE user_id = $1 AND event_id = $2', [userId, eventId])
  }

  async listSaved(userId: string): Promise<EventRecord[]> {
    const { rows } = await this.pool.query<EventRow>(
      `${SELECT} JOIN saved_events mine ON mine.event_id = e.id AND mine.user_id::text = $1 ORDER BY e.starts_at, e.name`,
      [userId],
    )
    return rows.map(toRecord)
  }

  async delete(id: string): Promise<boolean> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      // Locking the event makes a booking in flight finish (or wait) before we look.
      await client.query('SELECT 1 FROM events WHERE id = $1 FOR UPDATE', [id])
      const { rowCount } = await client.query(`SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed' LIMIT 1`, [id])
      if (rowCount) {
        await client.query('ROLLBACK')
        return false
      }
      await client.query('DELETE FROM events WHERE id = $1', [id])
      await client.query('COMMIT')
      return true
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }
}
