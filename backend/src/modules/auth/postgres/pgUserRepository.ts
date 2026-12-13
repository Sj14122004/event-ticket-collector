import type { Pool } from 'pg'
import { EmailTakenError } from '../../../shared/errors'
import type { NewUser, User, UserRepository } from '../repositories'
import type { UserRole } from '../tokenService'
import { isUuid, UNIQUE_VIOLATION } from './postgresHelpers'

interface UserRow {
  id: string
  name: string
  email: string
  password_hash: string | null
  role: UserRole
  google_id: string | null
}

const COLUMNS = 'id, name, email, password_hash, role, google_id'

const toUser = (row: UserRow): User => ({
  id: row.id,
  name: row.name,
  email: row.email,
  role: row.role,
  passwordHash: row.password_hash,
  googleId: row.google_id,
})

export class PgUserRepository implements UserRepository {
  private readonly pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async findByEmail(email: string): Promise<User | null> {
    const { rows } = await this.pool.query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE email = $1`, [email])
    return rows[0] ? toUser(rows[0]) : null
  }

  async findById(id: string): Promise<User | null> {
    if (!isUuid(id)) return null
    const { rows } = await this.pool.query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id])
    return rows[0] ? toUser(rows[0]) : null
  }

  async findByGoogleId(googleId: string): Promise<User | null> {
    const { rows } = await this.pool.query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE google_id = $1`, [googleId])
    return rows[0] ? toUser(rows[0]) : null
  }

  async create({ name, email, passwordHash, googleId }: NewUser): Promise<User> {
    try {
      const { rows } = await this.pool.query<UserRow>(
        `INSERT INTO users (name, email, password_hash, google_id) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
        [name, email, passwordHash, googleId ?? null],
      )
      return toUser(rows[0])
    } catch (error) {
      // The unique indexes decide races between simultaneous sign-ups.
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) throw new EmailTakenError()
      throw error
    }
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await this.pool.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [userId, passwordHash])
  }

  async makeAdmin(userId: string): Promise<void> {
    await this.pool.query(`UPDATE users SET role = 'admin', updated_at = now() WHERE id = $1`, [userId])
  }

  async linkGoogleAccount(userId: string, googleId: string): Promise<User> {
    const { rows } = await this.pool.query<UserRow>(
      `UPDATE users SET google_id = $2, password_hash = NULL, updated_at = now() WHERE id = $1 RETURNING ${COLUMNS}`,
      [userId, googleId],
    )
    return toUser(rows[0])
  }
}
