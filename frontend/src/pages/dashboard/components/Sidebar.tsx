import { NavLink } from 'react-router'
import type { Pass } from '../passes'
import { navItems } from '../sections'
import { formatTimeLeft, useCountdown } from '../useCountdown'
import { PassQrCode } from './TicketCodes'

const itemClass = 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-medium transition-colors'

/** Left navigation, with the next pass pinned at the bottom. Items without a page yet say so. */
export function Sidebar({ nextPass, onOpenPass }: { nextPass?: Pass; onOpenPass: () => void }) {
  return (
    <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 flex-col border-r border-line px-3 py-5 lg:flex">
      <nav aria-label="Main">
        <ul className="space-y-1">
          {navItems.map((item) => (
            <li key={item.label}>
              {item.to ? (
                <NavLink
                  to={item.to}
                  end
                  className={({ isActive }) =>
                    `${itemClass} ${isActive ? 'bg-line/60 text-white shadow-[inset_3px_0_0_var(--color-signal)]' : 'text-mute hover:bg-surface hover:text-ink'}`
                  }
                >
                  {item.icon}
                  {item.label}
                </NavLink>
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

      {nextPass && <NextPass pass={nextPass} onOpen={onOpenPass} />}
    </aside>
  )
}

function NextPass({ pass, onOpen }: { pass: Pass; onOpen: () => void }) {
  const left = useCountdown(pass.startsAt, 30_000)
  return (
    <button type="button" onClick={onOpen} className="mt-auto rounded-2xl border border-line bg-surface p-4 text-left hover:border-zinc-500">
      <span className="block text-sm font-semibold text-ink">Next pass</span>
      <span className="block text-sm text-mute">
        {pass.venue} in {formatTimeLeft(left)}
      </span>
      <span className="mt-3 flex items-center justify-between rounded-xl bg-gradient-to-r from-signal-deep/70 to-signal/50 p-2.5">
        <span className="font-display text-lg tracking-wide text-white">{pass.title}</span>
        <PassQrCode code={pass.id} className="h-12 w-12" />
      </span>
    </button>
  )
}
