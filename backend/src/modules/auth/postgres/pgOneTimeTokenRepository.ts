import type { Pool } from 'pg'
import type { OneTimeTokenPurpose, OneTimeTokenRepository } from '../repositories'

export class PgOneTimeTokenRepository implements OneTimeTokenRepository {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async create({ userId, purpose, tokenHash, expiresAt }: { userId: string; purpose: OneTimeTokenPurpose; tokenHash: string; expiresAt: Date }): Promise<void> {
    await this.pool.query(
      'INSERT INTO one_time_tokens (token_hash, user_id, purpose, expires_at) VALUES ($1, $2, $3, $4)',
      [tokenHash, userId, purpose, expiresAt],
    )
  }

  /** A single conditional UPDATE: if the same link is used twice at once, only one request wins. */
  async consume(tokenHash: string, purpose: OneTimeTokenPurpose): Promise<string | null> {
    const { rows } = await this.pool.query<{ user_id: string }>(
      `UPDATE one_time_tokens SET used_at = now()
       WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
       RETURNING user_id`,
      [tokenHash, purpose],
    )
    return rows[0]?.user_id ?? null
  }
}
