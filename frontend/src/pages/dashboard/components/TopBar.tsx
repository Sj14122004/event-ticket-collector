import { Link } from 'react-router'
import { loyalty, userCity } from '../../../data/dashboardData'
import type { AuthUser } from '../../../services/authService'
import { BellIcon, FlameIcon, PinIcon, SearchIcon } from './Icons'

const sections = [
  { label: 'Explore', href: '#recommended' },
  { label: 'My passes', href: '#passes' },
  { label: 'Live perks', href: '#perks' },
  { label: 'Rewards', href: '#rewards' },
]

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

interface TopBarProps {
  user: AuthUser
  search: string
  onSearch: (value: string) => void
  onNotify: (message: string) => void
}

/** Logo, search (filters "Recommended for you"), jump links, location, streak and the account. */
export function TopBar({ user, search, onSearch, onNotify }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-rim bg-night/90 backdrop-blur">
      <div className="flex h-16 items-center gap-4 px-4 lg:px-6">
        <Link to="/dashboard" className="flex shrink-0 items-center gap-2" aria-label="Encore dashboard">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-signal" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-night" />
          </span>
          <span className="font-display text-2xl tracking-wide text-zinc-50">ENCORE</span>
        </Link>

        <label className="relative ml-2 hidden w-full max-w-xs md:block">
          <span className="sr-only">Search events</span>
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Search events, artists, venues"
            className="h-10 w-full rounded-lg border border-rim bg-panel pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none"
          />
        </label>

        <nav aria-label="Dashboard sections" className="hidden items-center gap-5 xl:flex">
          {sections.map((section) => (
            <a key={section.href} href={section.href} className="text-sm font-medium text-zinc-400 hover:text-zinc-50">
              {section.label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2.5">
          <span className="hidden items-center gap-1.5 rounded-lg border border-rim bg-panel px-3 py-2 text-sm text-zinc-200 lg:flex">
            <PinIcon className="h-4 w-4 text-zinc-400" />
            {userCity}
          </span>
          <span className="hidden items-center gap-1.5 rounded-lg border border-gold/30 bg-gold/10 px-3 py-2 text-sm font-semibold text-gold sm:flex">
            <FlameIcon className="h-4 w-4" />
            {loyalty.streakDays}-day streak
          </span>
          <button
            type="button"
            onClick={() => onNotify('You’re all caught up. No new notifications.')}
            className="relative grid h-10 w-10 place-items-center rounded-lg border border-rim bg-panel text-zinc-300 hover:text-white"
            aria-label="Notifications"
          >
            <BellIcon />
          </button>
          <Link to="/account" className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-panel" aria-label={`Account settings for ${user.name}`}>
            <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-signal to-gold text-sm font-bold text-white" aria-hidden="true">
              {initials(user.name)}
            </span>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-sm font-semibold text-zinc-100">{user.name}</span>
              <span className="mt-0.5 inline-block rounded bg-gold px-1.5 text-[11px] font-bold text-zinc-950">{loyalty.tier} member</span>
            </span>
          </Link>
        </div>
      </div>
    </header>
  )
}
