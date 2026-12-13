import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Pass } from '../../../data/dashboardData'
import { formatTimeLeft, useCountdown } from '../useCountdown'
import { BookmarkIcon, ChartIcon, CompassIcon, GearIcon, GiftIcon, HomeIcon, StarIcon, TicketIcon, UsersIcon } from './Icons'
import { PassQrCode } from './TicketCodes'

type Item = { label: string; icon: ReactNode; to?: string; href?: string }

const items: Item[] = [
  { label: 'Home', icon: <HomeIcon />, to: '/dashboard' },
  { label: 'Discover', icon: <CompassIcon />, href: '#recommended' },
  { label: 'Tickets', icon: <TicketIcon />, href: '#passes' },
  { label: 'Saved', icon: <BookmarkIcon /> },
  { label: 'Win & perks', icon: <GiftIcon />, href: '#perks' },
  { label: 'Rewards', icon: <StarIcon />, href: '#rewards' },
  { label: 'Squad booking', icon: <UsersIcon />, href: '#squad' },
  { label: 'Analytics', icon: <ChartIcon /> },
  { label: 'Settings', icon: <GearIcon />, to: '/account' },
]

const itemClass = 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-medium transition-colors'

/** Left navigation, with the next pass pinned at the bottom. Items without a page yet say so. */
export function Sidebar({ nextPass, onOpenPass }: { nextPass: Pass; onOpenPass: () => void }) {
  const left = useCountdown(nextPass.startsAt, 30_000)
  return (
    <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 flex-col border-r border-line px-3 py-5 lg:flex">
      <nav aria-label="Main">
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.label}>
              {item.to === '/dashboard' ? (
                <Link to={item.to} aria-current="page" className={`${itemClass} bg-line/60 text-white shadow-[inset_3px_0_0_var(--color-signal)]`}>
                  {item.icon}
                  {item.label}
                </Link>
              ) : item.to ? (
                <Link to={item.to} className={`${itemClass} text-mute hover:bg-surface hover:text-ink`}>
                  {item.icon}
                  {item.label}
                </Link>
              ) : item.href ? (
                <a href={item.href} className={`${itemClass} text-mute hover:bg-surface hover:text-ink`}>
                  {item.icon}
                  {item.label}
                </a>
              ) : (
                <span aria-disabled="true" className={`${itemClass} cursor-default text-zinc-600`}>
                  {item.icon}
                  {item.label}
                  <span className="ml-auto rounded bg-line/60 px-1.5 py-0.5 text-[11px] text-zinc-500">Soon</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      </nav>

      <button
        type="button"
        onClick={onOpenPass}
        className="mt-auto rounded-2xl border border-line bg-surface p-4 text-left hover:border-zinc-500"
      >
        <span className="block text-sm font-semibold text-ink">Next pass</span>
        <span className="block text-sm text-mute">
          {nextPass.venue} in {formatTimeLeft(left)}
        </span>
        <span className="mt-3 flex items-center justify-between rounded-xl bg-gradient-to-r from-signal-deep/70 to-signal/50 p-2.5">
          <span className="font-display text-lg tracking-wide text-white">{nextPass.title}</span>
          <PassQrCode code={nextPass.id} className="h-12 w-12" />
        </span>
      </button>
    </aside>
  )
}
