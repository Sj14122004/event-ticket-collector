import { createContext, useContext } from 'react'
import type { Booking, Rewards, Settings } from '../../services/api'
import type { Loaded } from './useLoad'

/** Data more than one dashboard page shows, loaded once by DashboardPage. */
export interface DashboardData {
  bookings: Loaded<Booking[]>
  settings: Loaded<Settings>
  rewards: Loaded<Rewards>
  /** Shows a short message at the bottom of the screen. */
  notify: (message: string) => void
  /** After booking or cancelling: tickets, rewards and the bell all change. */
  refreshAfterBooking: () => void
}

export const DashboardContext = createContext<DashboardData | null>(null)

export function useDashboard(): DashboardData {
  const data = useContext(DashboardContext)
  if (!data) throw new Error('useDashboard must be used inside DashboardPage')
  return data
}
