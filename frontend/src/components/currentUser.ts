import { createContext, useContext } from 'react'
import type { AuthUser } from '../services/authService'

/** The logged-in user, provided by RequireAuth to the pages it protects. */
export const CurrentUserContext = createContext<AuthUser | null>(null)

export function useCurrentUser(): AuthUser {
  const user = useContext(CurrentUserContext)
  if (!user) throw new Error('useCurrentUser must be used inside RequireAuth')
  return user
}
