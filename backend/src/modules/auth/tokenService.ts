import jwt from 'jsonwebtoken'

export type UserRole = 'user' | 'admin'

export interface TokenSubject {
  id: string
  role: UserRole
}

export interface TokenClaims {
  userId: string
  role: UserRole
}

/**
 * How long a login lasts: until the browser closes (the token itself expires after a day),
 * a week (new accounts) or a month ("remember me", Google, passkeys).
 */
export type SessionLength = 'browser' | 'week' | 'month'

export const SESSION_LENGTH_SECONDS: Record<SessionLength, number> = {
  browser: 24 * 60 * 60,
  week: 7 * 24 * 60 * 60,
  month: 30 * 24 * 60 * 60,
}

export interface TokenService {
  issue(subject: TokenSubject, options: { length: SessionLength }): string
  /** Returns the claims of a valid token, or null if it is forged, edited or expired. */
  verify(token: string): TokenClaims | null
}

const MIN_SECRET_LENGTH = 32
const ALGORITHM = 'HS256'

/**
 * Stateless JWT login tokens. Any server instance can verify them without a database
 * lookup, which lets the API scale out horizontally.
 */
export class JwtTokenService implements TokenService {
  private readonly secret: string

  constructor(secret: string) {
    if (secret.length < MIN_SECRET_LENGTH) {
      throw new Error(`JWT secret must be at least ${MIN_SECRET_LENGTH} characters long`)
    }
    this.secret = secret
  }

  issue(subject: TokenSubject, { length }: { length: SessionLength }): string {
    return jwt.sign({ role: subject.role }, this.secret, {
      subject: subject.id,
      algorithm: ALGORITHM,
      expiresIn: SESSION_LENGTH_SECONDS[length],
    })
  }

  verify(token: string): TokenClaims | null {
    try {
      const payload = jwt.verify(token, this.secret, { algorithms: [ALGORITHM] })
      if (typeof payload === 'string' || !payload.sub) return null
      const role = payload.role === 'admin' ? 'admin' : 'user'
      return { userId: payload.sub, role }
    } catch {
      return null
    }
  }
}
