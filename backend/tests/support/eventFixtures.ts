import type { Pool } from 'pg'
import { PgUserRepository } from '../../src/modules/auth/postgres/pgUserRepository'
import type { EventInput } from '../../src/modules/events/eventService'

export const DAY = 24 * 60 * 60 * 1000
export const inDays = (days: number) => new Date(Date.now() + days * DAY)

/** Two ordinary users and an admin, in the test database. */
export async function createPeople(pool: Pool) {
  const users = new PgUserRepository(pool)
  const priya = await users.create({ name: 'Priya Kumar', email: 'priya@example.com', passwordHash: 'h' })
  const ravi = await users.create({ name: 'Ravi Shah', email: 'ravi@example.com', passwordHash: 'h' })
  const admin = await users.create({ name: 'Ada Admin', email: 'admin@example.com', passwordHash: 'h' })
  await pool.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [admin.id])
  return {
    priya: { id: priya.id, role: 'user' as const },
    ravi: { id: ravi.id, role: 'user' as const },
    admin: { id: admin.id, role: 'admin' as const },
  }
}

/** A seeded venue's id (the seed migration's venues survive test resets). */
export async function venueIn(pool: Pool, city: string, name?: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT id FROM venues WHERE city = $1 AND ($2::text IS NULL OR name = $2) ORDER BY name LIMIT 1`,
    [city, name ?? null],
  )
  if (!rows[0]) throw new Error(`No seeded venue in ${city}`)
  return rows[0].id
}

export function eventInput(venueId: string, overrides: Partial<EventInput> = {}): EventInput {
  return {
    code: 'NEON-LIVE',
    name: 'Neon Tides Live',
    description: 'An electronic night on the waterfront.',
    category: 'concert',
    venueId,
    startsAt: inDays(10),
    price: 1499,
    seats: 200,
    ...overrides,
  }
}
