import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { getSession } from '../services/authService'

/** Shows its page only to someone who is logged in; everyone else is sent to the login page. */
export function RequireAuth({ children }: { children: ReactNode }) {
  if (!getSession()) return <Navigate to="/login" replace />
  return children
}
