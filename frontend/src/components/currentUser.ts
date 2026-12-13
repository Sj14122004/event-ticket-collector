import { createContext, useContext, useEffect, useState } from 'react'
import { fetchCurrentUser, type AuthUser } from '../services/authService'

/** The logged-in user, provided by RequireAuth to the pages it protects. */
export const CurrentUserContext = createContext<AuthUser | null>(null)

export function useCurrentUser(): AuthUser {
  const user = useContext(CurrentUserContext)
  if (!user) throw new Error('useCurrentUser must be used inside RequireAuth')
  return user
}

/**
 * Asks the API whether someone is logged in, for pages anyone can open (home, login).
 * undefined while checking, then the user or null. Network errors count as logged out.
 */
export function useSignedInUser(): AuthUser | null | undefined {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined)
  useEffect(() => {
    let active = true
    fetchCurrentUser()
      .then((found) => active && setUser(found))
      .catch(() => active && setUser(null))
    return () => {
      active = false
    }
  }, [])
  return user
}
