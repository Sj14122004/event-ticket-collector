import type { UserRole } from './tokenService'

/** A stored user. `passwordHash` is null for accounts that only sign in without a password. */
export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  passwordHash: string | null
  /** Google's id for the account ("sub"), once the user has signed in with Google. */
  googleId: string | null
}

/** What the API is allowed to show about a user. */
export type PublicUser = Omit<User, 'passwordHash' | 'googleId'>

export interface NewUser {
  name: string
  email: string
  passwordHash: string | null
  googleId?: string
}

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>
  findById(id: string): Promise<User | null>
  findByGoogleId(googleId: string): Promise<User | null>
  /** Throws EmailTakenError if the email (or Google id) is already registered. */
  create(user: NewUser): Promise<User>
  updatePassword(userId: string, passwordHash: string): Promise<void>
  /**
   * Ties an account to a Google login and removes its password: Google has just proved who owns
   * the email, and the password was set without any such proof (see AuthService.continueWithGoogle).
   */
  linkGoogleAccount(userId: string, googleId: string): Promise<User>
}

/** Tracks recent failed logins per email, to decide when to ask for a human check. */
export interface LoginFailureRepository {
  countRecent(email: string): Promise<number>
  /** Records a failure and returns the new recent count. */
  recordFailure(email: string): Promise<number>
  clear(email: string): Promise<void>
}

export type OneTimeTokenPurpose = 'magic_link' | 'password_reset'

/** Single-use tokens for magic links and password resets. Only a hash of each token is stored. */
export interface OneTimeTokenRepository {
  create(token: { userId: string; purpose: OneTimeTokenPurpose; tokenHash: string; expiresAt: Date }): Promise<void>
  /** Marks a valid, unused, unexpired token as used and returns its user id; otherwise null. */
  consume(tokenHash: string, purpose: OneTimeTokenPurpose): Promise<string | null>
}
