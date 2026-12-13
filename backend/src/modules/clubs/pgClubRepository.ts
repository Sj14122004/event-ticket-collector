import type { Pool } from 'pg'
import type { Club, ClubRepository } from './clubService'

export class PgClubRepository implements ClubRepository {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async list(city?: string): Promise<Club[]> {
    const { rows } = await this.pool.query<Club>(
      `SELECT v.id, v.name, v.area, v.city, c.music, c.hours, c.image_url AS "imageUrl"
       FROM clubs c JOIN venues v ON v.id = c.venue_id
       WHERE $1::text IS NULL OR lower(v.city) = lower($1)
       ORDER BY v.city, v.name`,
      [city ?? null],
    )
    return rows
  }
}
