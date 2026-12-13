import type { Pool } from 'pg'
import type { StoredChallenge, WebAuthnCeremony, WebAuthnChallengeRepository } from '../repositories'
import { isUuid } from './postgresHelpers'

export class PgWebAuthnChallengeRepository implements WebAuthnChallengeRepository {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  /** Also sweeps out expired challenges, so abandoned ceremonies don't pile up. */
  async create({ challenge, ceremony, userId, expiresAt }: StoredChallenge & { ceremony: WebAuthnCeremony; expiresAt: Date }): Promise<string> {
    const { rows } = await this.pool.query<{ id: string }>(
      `WITH swept AS (DELETE FROM webauthn_challenges WHERE expires_at <= now())
       INSERT INTO webauthn_challenges (challenge, ceremony, user_id, expires_at) VALUES ($1, $2, $3, $4) RETURNING id`,
      [challenge, ceremony, userId, expiresAt],
    )
    return rows[0].id
  }

  /** A single DELETE ... RETURNING: if the same challenge is sent twice at once, only one request gets it. */
  async consume(id: string, ceremony: WebAuthnCeremony): Promise<StoredChallenge | null> {
    if (!isUuid(id)) return null
    const { rows } = await this.pool.query<{ challenge: string; user_id: string | null }>(
      `DELETE FROM webauthn_challenges WHERE id = $1 AND ceremony = $2 AND expires_at > now()
       RETURNING challenge, user_id`,
      [id, ceremony],
    )
    return rows[0] ? { challenge: rows[0].challenge, userId: rows[0].user_id } : null
  }
}
