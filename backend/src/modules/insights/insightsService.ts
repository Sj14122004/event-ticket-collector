import type { Pool } from 'pg'
import { PROMO_CODES } from '../bookings/bookingService'
import type { EventCategory } from '../events/eventTypes'

export const CONTESTS = ['draw', 'raffle'] as const
export type Contest = (typeof CONTESTS)[number]

/** Points needed for each tier, lowest first. */
export const TIERS = [
  { name: 'Bronze', at: 0, perk: 'Early access to new events' },
  { name: 'Silver', at: 500, perk: '5% off your next booking' },
  { name: 'Gold', at: 2000, perk: 'Priority entry at partner venues' },
  { name: 'Platinum', at: 5000, perk: '10% off your next booking' },
] as const

const RUPEES_PER_POINT = 10
const DRAW_ENTRIES_PER_TICKET = 5
const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/** Contests close on Sunday at 20:00 in India (14:30 UTC). */
export function nextContestClose(now: Date): Date {
  const close = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 14, 30))
  close.setUTCDate(close.getUTCDate() + ((7 - close.getUTCDay()) % 7))
  if (close <= now) close.setUTCDate(close.getUTCDate() + 7)
  return close
}

export interface Rewards {
  points: number
  tier: string
  perk: string
  nextTier: { name: string; at: number; pointsToGo: number } | null
}

export interface Perks {
  draw: { closesAt: Date; entered: boolean; entries: number }
  raffle: { closesAt: Date; entered: boolean }
  offer: { code: string; percentOff: number }
}

export interface Analytics {
  totals: { bookings: number; tickets: number; spent: number; saved: number; upcoming: number; attended: number }
  byMonth: { month: string; tickets: number; spent: number }[]
  byCategory: { category: EventCategory; tickets: number; spent: number }[]
}

const OFFER_CODE = 'FLASH20'

/** Rewards, perks and analytics: read-only views over the user's own confirmed bookings. */
export class InsightsService {
  private readonly pool: Pool
  private readonly now: () => Date

  constructor({ pool, now }: { pool: Pool; now?: () => Date }) {
    this.pool = pool
    this.now = now ?? (() => new Date())
  }

  async rewards(userId: string): Promise<Rewards> {
    const { rows } = await this.pool.query<{ spent: string }>(
      `SELECT coalesce(sum(total_price), 0) AS spent FROM bookings WHERE user_id = $1 AND status = 'confirmed'`,
      [userId],
    )
    const points = Math.floor(Number(rows[0].spent) / RUPEES_PER_POINT)
    const index = TIERS.filter((tier) => points >= tier.at).length - 1
    const tier = TIERS[index]
    const next = TIERS[index + 1]
    return {
      points,
      tier: tier.name,
      perk: tier.perk,
      nextTier: next ? { name: next.name, at: next.at, pointsToGo: next.at - points } : null,
    }
  }

  async perks(userId: string): Promise<Perks> {
    const closesAt = nextContestClose(this.now())
    const opensAt = new Date(closesAt.getTime() - WEEK_MS)
    const [entries, tickets] = await Promise.all([
      this.pool.query<{ contest: Contest }>('SELECT contest FROM perk_entries WHERE user_id = $1 AND week_of = $2', [userId, weekOf(closesAt)]),
      this.pool.query<{ tickets: string }>(
        `SELECT coalesce(sum(tickets), 0) AS tickets FROM bookings
         WHERE user_id = $1 AND status = 'confirmed' AND created_at > $2 AND created_at <= $3`,
        [userId, opensAt, closesAt],
      ),
    ])
    const entered = (contest: Contest) => entries.rows.some((row) => row.contest === contest)
    return {
      draw: { closesAt, entered: entered('draw'), entries: (entered('draw') ? 1 : 0) + DRAW_ENTRIES_PER_TICKET * Number(tickets.rows[0].tickets) },
      raffle: { closesAt, entered: entered('raffle') },
      offer: { code: OFFER_CODE, percentOff: PROMO_CODES[OFFER_CODE] },
    }
  }

  /** Entering twice in a week changes nothing. */
  async enter(userId: string, contest: Contest): Promise<Perks> {
    await this.pool.query('INSERT INTO perk_entries (user_id, contest, week_of) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [
      userId,
      contest,
      weekOf(nextContestClose(this.now())),
    ])
    return this.perks(userId)
  }

  async analytics(userId: string): Promise<Analytics> {
    const confirmed = `FROM bookings b JOIN events e ON e.id = b.event_id WHERE b.user_id = $1 AND b.status = 'confirmed'`
    const [totals, byMonth, byCategory] = await Promise.all([
      this.pool.query<{ bookings: string; tickets: string; spent: string; saved: string; upcoming: string; attended: string }>(
        `SELECT count(*) AS bookings, coalesce(sum(b.tickets), 0) AS tickets, coalesce(sum(b.total_price), 0) AS spent,
                coalesce(sum(b.discount), 0) AS saved, count(*) FILTER (WHERE e.starts_at > now()) AS upcoming,
                count(*) FILTER (WHERE e.starts_at <= now()) AS attended ${confirmed}`,
        [userId],
      ),
      this.pool.query<{ month: string; tickets: string; spent: string }>(
        `SELECT to_char(b.created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month, sum(b.tickets) AS tickets, sum(b.total_price) AS spent
         ${confirmed} AND b.created_at > now() - interval '12 months' GROUP BY 1 ORDER BY 1`,
        [userId],
      ),
      this.pool.query<{ category: EventCategory; tickets: string; spent: string }>(
        `SELECT e.category, sum(b.tickets) AS tickets, sum(b.total_price) AS spent ${confirmed} GROUP BY 1 ORDER BY 3 DESC, 1`,
        [userId],
      ),
    ])
    const t = totals.rows[0]
    return {
      totals: {
        bookings: Number(t.bookings),
        tickets: Number(t.tickets),
        spent: Number(t.spent),
        saved: Number(t.saved),
        upcoming: Number(t.upcoming),
        attended: Number(t.attended),
      },
      byMonth: byMonth.rows.map((row) => ({ month: row.month, tickets: Number(row.tickets), spent: Number(row.spent) })),
      byCategory: byCategory.rows.map((row) => ({ category: row.category, tickets: Number(row.tickets), spent: Number(row.spent) })),
    }
  }
}

const weekOf = (closesAt: Date) => closesAt.toISOString().slice(0, 10)
