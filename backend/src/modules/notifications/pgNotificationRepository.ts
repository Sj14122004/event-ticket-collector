import type { Pool } from 'pg'
import { isUuid } from '../auth/postgres/postgresHelpers'
import type { NewNotification, NotificationKind, Notifier } from './notifier'

export interface NotificationView {
  id: string
  kind: NotificationKind
  title: string
  body: string
  link: string | null
  createdAt: Date
  read: boolean
}

export const REMINDER_WINDOW_HOURS = 24

export class PgNotificationRepository implements Notifier {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async notify(userIds: string | string[], { kind, title, body, link }: NewNotification): Promise<void> {
    const ids = ([] as string[]).concat(userIds)
    if (ids.length === 0) return
    try {
      await this.pool.query(
        `INSERT INTO notifications (user_id, kind, title, body, link)
         SELECT unnest($1::uuid[]), $2, $3, $4, $5`,
        [ids, kind, title.slice(0, 200), body.slice(0, 500), link ?? null],
      )
    } catch (error) {
      console.error('Could not save a notification', error)
    }
  }

  /** Adds one reminder per confirmed booking whose event starts within the window. */
  async addDueReminders(userId: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO notifications (user_id, kind, title, body, link, dedupe_key)
       SELECT b.user_id, 'event_reminder', e.name || ' starts soon',
              'Your ' || b.tickets || CASE WHEN b.tickets = 1 THEN ' ticket is' ELSE ' tickets are' END || ' in Tickets. Pass code ' || b.pass_code || '.',
              '/dashboard/tickets', 'reminder:' || b.id
       FROM bookings b JOIN events e ON e.id = b.event_id
       WHERE b.user_id = $1 AND b.status = 'confirmed'
         AND e.starts_at > now() AND e.starts_at <= now() + make_interval(hours => $2)
       ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
      [userId, REMINDER_WINDOW_HOURS],
    )
  }

  async list(userId: string, limit: number): Promise<{ notifications: NotificationView[]; unreadCount: number }> {
    const [list, unread] = await Promise.all([
      this.pool.query<{ id: string; kind: NotificationKind; title: string; body: string; link: string | null; created_at: Date; read: boolean }>(
        `SELECT id, kind, title, body, link, created_at, read_at IS NOT NULL AS read
         FROM notifications WHERE user_id = $1 ORDER BY created_at DESC, id LIMIT $2`,
        [userId, limit],
      ),
      this.pool.query<{ count: string }>('SELECT count(*) FROM notifications WHERE user_id = $1 AND read_at IS NULL', [userId]),
    ])
    return {
      notifications: list.rows.map(({ created_at, ...row }) => ({ ...row, createdAt: created_at })),
      unreadCount: Number(unread.rows[0].count),
    }
  }

  /** False when there's no such notification for this user. */
  async markRead(id: string, userId: string): Promise<boolean> {
    if (!isUuid(id)) return false
    const { rowCount } = await this.pool.query(
      'UPDATE notifications SET read_at = coalesce(read_at, now()) WHERE id = $1 AND user_id = $2',
      [id, userId],
    )
    return rowCount === 1
  }

  async markAllRead(userId: string): Promise<void> {
    await this.pool.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [userId])
  }
}
