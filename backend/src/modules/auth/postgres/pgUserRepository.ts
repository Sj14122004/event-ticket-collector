import type { Pool } from 'pg'
import { EmailTakenError } from '../../../shared/errors'
import type { NewUser, User, UserRepository } from '../repositories'
import type { UserRole } from '../tokenService'

interface UserRow {
  id: string
  name: string
  email: string
  password_hash: string | null
  role: UserRole
}

const COLUMNS = 'id, name, email, password_hash, role'
const UNIQUE_VIOLATION = '23505'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const toUser = (row: UserRow): User => ({ id: row.id, name: row.name, email: row.email, role: row.role, passwordHash: row.password_hash })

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
    if (!UUID_PATTERN.test(id)) return null
    const { rows } = await this.pool.query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id])
    return rows[0] ? toUser(rows[0]) : null
  }

  async create({ name, email, passwordHash }: NewUser): Promise<User> {
    try {
      const { rows } = await this.pool.query<UserRow>(
        `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
        [name, email, passwordHash],
      )
      return toUser(rows[0])
    } catch (error) {
      // The unique index decides races between simultaneous sign-ups.
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) throw new EmailTakenError()
      throw error
    }
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await this.pool.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [userId, passwordHash])
  }
}
