import type { ReactNode } from 'react'
import { BookmarkIcon, ChartIcon, CompassIcon, DiscoIcon, GearIcon, GiftIcon, StarIcon, TicketIcon, UsersIcon } from './components/Icons'

/** A page of the dashboard, at /dashboard/<id>. /dashboard itself opens Discover. */
export type SectionId = 'discover' | 'clubs' | 'tickets' | 'saved' | 'perks' | 'rewards' | 'squad' | 'analytics' | 'settings'

const SECTION_IDS: SectionId[] = ['discover', 'clubs', 'tickets', 'saved', 'perks', 'rewards', 'squad', 'analytics', 'settings']

export interface NavItem {
  label: string
  icon: ReactNode
  /** Where it goes; absent for pages not built yet. */
  to?: string
}

export const dashboardPath = (id: SectionId) => `/dashboard/${id}`

export const navItems: NavItem[] = [
  { label: 'Discover', icon: <CompassIcon />, to: dashboardPath('discover') },
  { label: 'Clubs', icon: <DiscoIcon />, to: dashboardPath('clubs') },
  { label: 'Tickets', icon: <TicketIcon />, to: dashboardPath('tickets') },
  { label: 'Saved', icon: <BookmarkIcon />, to: dashboardPath('saved') },
  { label: 'Win & perks', icon: <GiftIcon />, to: dashboardPath('perks') },
  { label: 'Rewards', icon: <StarIcon />, to: dashboardPath('rewards') },
  { label: 'Squad booking', icon: <UsersIcon />, to: dashboardPath('squad') },
  { label: 'Analytics', icon: <ChartIcon />, to: dashboardPath('analytics') },
  { label: 'Settings', icon: <GearIcon />, to: dashboardPath('settings') },
]

export const isSectionId = (value: string): value is SectionId => (SECTION_IDS as string[]).includes(value)
