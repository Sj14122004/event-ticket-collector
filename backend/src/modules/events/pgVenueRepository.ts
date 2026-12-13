import type { Pool } from 'pg'
import { isUuid } from '../auth/postgres/postgresHelpers'
import type { City, NearbyVenue, Venue, VenueRepository } from './eventTypes'

const COLUMNS = 'id, name, area, city, latitude, longitude'

/** Great-circle distance in km from ($1, $2), by the haversine formula. */
const DISTANCE_KM = `6371 * 2 * asin(sqrt(
  power(sin(radians(latitude - $1) / 2), 2) +
  cos(radians($1)) * cos(radians(latitude)) * power(sin(radians(longitude - $2) / 2), 2)
))`

export class PgVenueRepository implements VenueRepository {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async find(id: string): Promise<Venue | null> {
    if (!isUuid(id)) return null
    const { rows } = await this.pool.query<Venue>(`SELECT ${COLUMNS} FROM venues WHERE id = $1`, [id])
    return rows[0] ?? null
  }

  async list(city?: string): Promise<Venue[]> {
    const { rows } = await this.pool.query<Venue>(
      `SELECT ${COLUMNS} FROM venues WHERE $1::text IS NULL OR lower(city) = lower($1) ORDER BY city, name`,
      [city ?? null],
    )
    return rows
  }

  async cities(options: { withUpcomingEvents?: boolean } = {}): Promise<City[]> {
    const onlyWithEvents = options.withUpcomingEvents
      ? 'WHERE EXISTS (SELECT 1 FROM events e JOIN venues ev ON ev.id = e.venue_id WHERE ev.city = venues.city AND e.starts_at > now())'
      : ''
    const { rows } = await this.pool.query<City>(
      `SELECT city AS name, avg(latitude) AS latitude, avg(longitude) AS longitude FROM venues ${onlyWithEvents} GROUP BY city ORDER BY city`,
    )
    return rows.map((row) => ({ name: row.name, latitude: Number(row.latitude), longitude: Number(row.longitude) }))
  }

  async nearest({ latitude, longitude }: { latitude: number; longitude: number }, limit: number): Promise<NearbyVenue[]> {
    const { rows } = await this.pool.query<Venue & { distance_km: number }>(
      `SELECT ${COLUMNS}, ${DISTANCE_KM} AS distance_km FROM venues ORDER BY distance_km LIMIT $3`,
      [latitude, longitude, limit],
    )
    return rows.map(({ distance_km, ...venue }) => ({ ...venue, distanceKm: Math.round(distance_km * 10) / 10 }))
  }
}
