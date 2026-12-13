import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useSignedInUser } from './currentUser'

/** For the login and sign-up pages: someone already logged in goes straight to the dashboard. */
export function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const user = useSignedInUser()
  if (user) return <Navigate to="/dashboard/discover" replace />
  // While checking, the page shows as usual, so logged-out visitors never wait.
  return children
}
