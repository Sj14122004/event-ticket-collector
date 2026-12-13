import type { Pool } from 'pg'
import type { Review, ReviewInput, ReviewRepository, ReviewTarget } from './reviewService'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The reviews column naming the target. Fixed strings only, never user input. */
const column = (target: ReviewTarget) => (target.kind === 'event' ? 'event_id' : 'club_id')

const SELECT_REVIEW = `
  SELECT r.id, u.name AS author, r.rating, r.comment, r.created_at AS "createdAt", r.user_id = $2 AS mine
  FROM reviews r JOIN users u ON u.id = r.user_id`

export class PgReviewRepository implements ReviewRepository {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async targetExists(target: ReviewTarget): Promise<boolean> {
    if (!UUID.test(target.id)) return false
    const sql = target.kind === 'event' ? 'SELECT 1 FROM events WHERE id = $1' : 'SELECT 1 FROM clubs WHERE venue_id = $1'
    const { rowCount } = await this.pool.query(sql, [target.id])
    return rowCount === 1
  }

  async list(target: ReviewTarget, viewerId: string): Promise<Review[]> {
    const { rows } = await this.pool.query<Review>(`${SELECT_REVIEW} WHERE r.${column(target)} = $1 ORDER BY r.created_at DESC, r.id`, [target.id, viewerId])
    return rows
  }

  async upsert(target: ReviewTarget, userId: string, { rating, comment }: ReviewInput): Promise<Review> {
    const col = column(target)
    const { rows } = await this.pool.query<{ id: string }>(
      `INSERT INTO reviews (${col}, user_id, rating, comment) VALUES ($1, $2, $3, $4)
       ON CONFLICT (${col}, user_id) WHERE ${col} IS NOT NULL
       DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, created_at = now()
       RETURNING id`,
      [target.id, userId, rating, comment],
    )
    const saved = await this.pool.query<Review>(`${SELECT_REVIEW} WHERE r.id = $1`, [rows[0].id, userId])
    return saved.rows[0]
  }
}
