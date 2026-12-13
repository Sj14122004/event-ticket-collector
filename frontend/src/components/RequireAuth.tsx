import { useEffect, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { fetchCurrentUser, type AuthUser } from '../services/authService'
import { CurrentUserContext } from './currentUser'

type Status = { state: 'checking' } | { state: 'signed-in'; user: AuthUser } | { state: 'signed-out' } | { state: 'offline' }

/**
 * Shows its page only to someone who is logged in; everyone else is sent to the login page.
 * The session lives in an HttpOnly cookie, so the only way to know is to ask the API.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>({ state: 'checking' })

  useEffect(() => {
    let active = true
    fetchCurrentUser()
      .then((user) => active && setStatus(user ? { state: 'signed-in', user } : { state: 'signed-out' }))
      .catch(() => active && setStatus({ state: 'offline' }))
    return () => {
      active = false
    }
  }, [])

  switch (status.state) {
    case 'checking':
      return <main className="min-h-screen bg-paper" aria-busy="true" />
    case 'signed-out':
      return <Navigate to="/login" replace />
    case 'offline':
      return (
        <main className="grid min-h-screen place-items-center bg-paper px-6 text-center text-zinc-700">
          <p role="alert">We can’t reach Encore right now. Check your connection and reload the page.</p>
        </main>
      )
    case 'signed-in':
      return <CurrentUserContext value={status.user}>{children}</CurrentUserContext>
  }
}
