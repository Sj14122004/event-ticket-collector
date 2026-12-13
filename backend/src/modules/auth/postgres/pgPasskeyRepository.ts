import type { AuthenticatorTransport } from '@simplewebauthn/server'
import type { Pool } from 'pg'
import { PasskeyAlreadyRegisteredError } from '../../../shared/errors'
import type { NewPasskey, Passkey, PasskeyDeviceType, PasskeyRepository } from '../repositories'
import { isUuid, UNIQUE_VIOLATION } from './postgresHelpers'

interface PasskeyRow {
  id: string
  user_id: string
  credential_id: string
  public_key: Buffer
  counter: string
  transports: AuthenticatorTransport[]
  device_type: PasskeyDeviceType
  backed_up: boolean
  name: string
  created_at: Date
  last_used_at: Date | null
}

const COLUMNS = 'id, user_id, credential_id, public_key, counter, transports, device_type, backed_up, name, created_at, last_used_at'

const toPasskey = (row: PasskeyRow): Passkey => ({
  id: row.id,
  userId: row.user_id,
  credentialId: row.credential_id,
  publicKey: new Uint8Array(row.public_key),
  // bigint comes back as a string; WebAuthn counters are 32-bit, so a number holds them exactly.
  counter: Number(row.counter),
  transports: row.transports,
  deviceType: row.device_type,
  backedUp: row.backed_up,
  name: row.name,
  createdAt: row.created_at,
  lastUsedAt: row.last_used_at,
})

export class PgPasskeyRepository implements PasskeyRepository {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async create(passkey: NewPasskey): Promise<Passkey> {
    try {
      const { rows } = await this.pool.query<PasskeyRow>(
        `INSERT INTO passkeys (user_id, credential_id, public_key, counter, transports, device_type, backed_up, name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNS}`,
        [
          passkey.userId,
          passkey.credentialId,
          Buffer.from(passkey.publicKey),
          passkey.counter,
          passkey.transports,
          passkey.deviceType,
          passkey.backedUp,
          passkey.name,
        ],
      )
      return toPasskey(rows[0])
    } catch (error) {
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) throw new PasskeyAlreadyRegisteredError()
      throw error
    }
  }

  async findByCredentialId(credentialId: string): Promise<Passkey | null> {
    const { rows } = await this.pool.query<PasskeyRow>(`SELECT ${COLUMNS} FROM passkeys WHERE credential_id = $1`, [credentialId])
    return rows[0] ? toPasskey(rows[0]) : null
  }

  async listByUser(userId: string): Promise<Passkey[]> {
    const { rows } = await this.pool.query<PasskeyRow>(
      `SELECT ${COLUMNS} FROM passkeys WHERE user_id = $1 ORDER BY created_at, id`,
      [userId],
    )
    return rows.map(toPasskey)
  }

  async recordUse(id: string, { counter, backedUp, usedAt }: { counter: number; backedUp: boolean; usedAt: Date }): Promise<void> {
    await this.pool.query('UPDATE passkeys SET counter = $2, backed_up = $3, last_used_at = $4 WHERE id = $1', [id, counter, backedUp, usedAt])
  }

  async delete(userId: string, id: string): Promise<boolean> {
    if (!isUuid(id)) return false
    const { rowCount } = await this.pool.query('DELETE FROM passkeys WHERE id = $1 AND user_id = $2', [id, userId])
    return rowCount === 1
  }
}
