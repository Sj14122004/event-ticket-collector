import type { Pool } from 'pg'
import type { LoginFailureRepository } from '../repositories'

/** Failures older than this (since the last one) no longer count. */
export const FAILURE_WINDOW_MINUTES = 15

export class PgLoginFailureRepository implements LoginFailureRepository {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async countRecent(email: string): Promise<number> {
    const { rows } = await this.pool.query<{ failure_count: number }>(
      `SELECT failure_count FROM login_failures
       WHERE email = $1 AND last_failed_at > now() - make_interval(mins => $2)`,
      [email, FAILURE_WINDOW_MINUTES],
    )
    return rows[0]?.failure_count ?? 0
  }

  /** One atomic upsert, so simultaneous failures are all counted without locks in the app. */
  async recordFailure(email: string): Promise<number> {
    const { rows } = await this.pool.query<{ failure_count: number }>(
      `INSERT INTO login_failures (email, failure_count, last_failed_at) VALUES ($1, 1, now())
       ON CONFLICT (email) DO UPDATE SET
         failure_count = CASE
           WHEN login_failures.last_failed_at > now() - make_interval(mins => $2) THEN login_failures.failure_count + 1
           ELSE 1
         END,
         last_failed_at = now()
       RETURNING failure_count`,
      [email, FAILURE_WINDOW_MINUTES],
    )
    return rows[0].failure_count
  }

  async clear(email: string): Promise<void> {
    await this.pool.query('DELETE FROM login_failures WHERE email = $1', [email])
  }
}
