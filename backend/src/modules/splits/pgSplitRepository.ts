import type { Pool, PoolClient } from 'pg'
import { isUuid, UNIQUE_VIOLATION } from '../auth/postgres/postgresHelpers'
import type { EventCategory } from '../events/eventTypes'
import type { CloseOutcome, CreateOutcome, JoinOutcome, LeaveOutcome, SplitRecord, SplitRepository } from './splitTypes'

interface SplitRow {
  id: string
  seats: number
  note: string
  host_id: string
  created_at: Date
  members: { userId: string; firstName: string }[]
  event_id: string
  event_code: string
  event_name: string
  event_category: EventCategory
  event_starts_at: Date
  event_price: string
  event_image_url: string | null
  venue_name: string
  venue_area: string
  venue_city: string
}

/** Members are only ever exposed by first name. */
const SELECT = `
  SELECT s.id, s.seats, s.note, s.host_id, s.created_at,
         (SELECT json_agg(json_build_object('userId', m.user_id, 'firstName', split_part(u.name, ' ', 1)) ORDER BY m.joined_at)
            FROM bill_split_members m JOIN users u ON u.id = m.user_id WHERE m.split_id = s.id) AS members,
         e.id AS event_id, e.code AS event_code, e.name AS event_name, e.category AS event_category, e.starts_at AS event_starts_at,
         e.price AS event_price, e.image_url AS event_image_url, v.name AS venue_name, v.area AS venue_area, v.city AS venue_city
  FROM bill_splits s JOIN events e ON e.id = s.event_id JOIN venues v ON v.id = e.venue_id`

const MEMBER_COUNT = '(SELECT count(*) FROM bill_split_members m WHERE m.split_id = s.id)'

const toRecord = (row: SplitRow): SplitRecord => ({
  id: row.id,
  seats: row.seats,
  note: row.note,
  hostId: row.host_id,
  createdAt: row.created_at,
  members: row.members ?? [],
  event: {
    id: row.event_id,
    code: row.event_code,
    name: row.event_name,
    category: row.event_category,
    startsAt: row.event_starts_at,
    price: Number(row.event_price),
    imageUrl: row.event_image_url,
    venue: { name: row.venue_name, area: row.venue_area, city: row.venue_city },
  },
})

export class PgSplitRepository implements SplitRepository {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async create({ eventId, hostId, seats, note }: { eventId: string; hostId: string; seats: number; note: string }): Promise<CreateOutcome> {
    if (!isUuid(eventId)) return { kind: 'not-found' }
    try {
      return await this.inTransaction(async (client) => {
        const { rows } = await client.query<{ started: boolean }>('SELECT starts_at <= now() AS started FROM events WHERE id = $1', [eventId])
        if (!rows[0]) return { kind: 'not-found' }
        if (rows[0].started) return { kind: 'started' }
        const inserted = await client.query<{ id: string }>(
          'INSERT INTO bill_splits (event_id, host_id, seats, note) VALUES ($1, $2, $3, $4) RETURNING id',
          [eventId, hostId, seats, note],
        )
        const id = inserted.rows[0].id
        await client.query('INSERT INTO bill_split_members (split_id, user_id) VALUES ($1, $2)', [id, hostId])
        return { kind: 'created', id }
      })
    } catch (error) {
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) return { kind: 'exists' }
      throw error
    }
  }

  async find(id: string): Promise<SplitRecord | null> {
    if (!isUuid(id)) return null
    const { rows } = await this.pool.query<SplitRow>(`${SELECT} WHERE s.id = $1 AND s.closed_at IS NULL`, [id])
    return rows[0] ? toRecord(rows[0]) : null
  }

  async listOpen(): Promise<SplitRecord[]> {
    const { rows } = await this.pool.query<SplitRow>(
      `${SELECT} WHERE s.closed_at IS NULL AND e.starts_at > now() AND ${MEMBER_COUNT} < s.seats
       ORDER BY e.starts_at, e.id, s.created_at LIMIT 300`,
    )
    return rows.map(toRecord)
  }

  async listForMember(userId: string): Promise<SplitRecord[]> {
    const { rows } = await this.pool.query<SplitRow>(
      `${SELECT} WHERE s.closed_at IS NULL AND EXISTS (SELECT 1 FROM bill_split_members m WHERE m.split_id = s.id AND m.user_id = $1)
       ORDER BY e.starts_at, s.created_at`,
      [userId],
    )
    return rows.map(toRecord)
  }

  async join(id: string, userId: string): Promise<JoinOutcome> {
    if (!isUuid(id)) return { kind: 'not-found' }
    return this.inTransaction(async (client) => {
      // Locking the split queues people joining at the same moment, so it can't overfill.
      const { rows } = await client.query<{ seats: number; started: boolean }>(
        `SELECT s.seats, e.starts_at <= now() AS started FROM bill_splits s JOIN events e ON e.id = s.event_id
         WHERE s.id = $1 AND s.closed_at IS NULL FOR UPDATE OF s`,
        [id],
      )
      const split = rows[0]
      if (!split) return { kind: 'not-found' }
      if (split.started) return { kind: 'started' }
      const members = await client.query<{ user_id: string }>('SELECT user_id FROM bill_split_members WHERE split_id = $1', [id])
      if (members.rows.some((member) => member.user_id === userId)) return { kind: 'already-member' }
      if (members.rows.length >= split.seats) return { kind: 'full' }
      await client.query('INSERT INTO bill_split_members (split_id, user_id) VALUES ($1, $2)', [id, userId])
      return { kind: 'joined' }
    })
  }

  async leave(id: string, userId: string): Promise<LeaveOutcome> {
    if (!isUuid(id)) return { kind: 'not-found' }
    const { rows } = await this.pool.query<{ host_id: string }>('SELECT host_id FROM bill_splits WHERE id = $1 AND closed_at IS NULL', [id])
    if (!rows[0]) return { kind: 'not-found' }
    if (rows[0].host_id === userId) return { kind: 'host' }
    await this.pool.query('DELETE FROM bill_split_members WHERE split_id = $1 AND user_id = $2', [id, userId])
    return { kind: 'left' }
  }

  async close(id: string, userId: string): Promise<CloseOutcome> {
    if (!isUuid(id)) return { kind: 'not-found' }
    const { rows } = await this.pool.query<{ host_id: string }>('SELECT host_id FROM bill_splits WHERE id = $1 AND closed_at IS NULL', [id])
    if (!rows[0]) return { kind: 'not-found' }
    if (rows[0].host_id !== userId) return { kind: 'not-host' }
    await this.pool.query('UPDATE bill_splits SET closed_at = now() WHERE id = $1', [id])
    return { kind: 'closed' }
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
