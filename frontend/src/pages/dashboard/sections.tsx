import type { ReactNode } from 'react'
import { BookmarkIcon, ChartIcon, CompassIcon, GearIcon, GiftIcon, HomeIcon, StarIcon, TicketIcon, UsersIcon } from './components/Icons'

/** A page of the dashboard, at /dashboard/<id> ("" is /dashboard itself). */
export type SectionId = '' | 'discover' | 'tickets' | 'saved' | 'perks' | 'rewards' | 'squad' | 'analytics' | 'settings'

const SECTION_IDS: SectionId[] = ['', 'discover', 'tickets', 'saved', 'perks', 'rewards', 'squad', 'analytics', 'settings']

export interface NavItem {
  label: string
  icon: ReactNode
  /** Where it goes; absent for pages not built yet. */
  to?: string
}

export const dashboardPath = (id: SectionId) => (id ? `/dashboard/${id}` : '/dashboard')

export const navItems: NavItem[] = [
  { label: 'Home', icon: <HomeIcon />, to: dashboardPath('') },
  { label: 'Discover', icon: <CompassIcon />, to: dashboardPath('discover') },
  { label: 'Tickets', icon: <TicketIcon />, to: dashboardPath('tickets') },
  { label: 'Saved', icon: <BookmarkIcon />, to: dashboardPath('saved') },
  { label: 'Win & perks', icon: <GiftIcon />, to: dashboardPath('perks') },
  { label: 'Rewards', icon: <StarIcon />, to: dashboardPath('rewards') },
  { label: 'Squad booking', icon: <UsersIcon />, to: dashboardPath('squad') },
  { label: 'Analytics', icon: <ChartIcon />, to: dashboardPath('analytics') },
  { label: 'Settings', icon: <GearIcon />, to: dashboardPath('settings') },
]

export const isSectionId = (value: string): value is SectionId => (SECTION_IDS as string[]).includes(value)
