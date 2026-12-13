import type { Pass } from '../passes'
import { formatTimeLeft, useCountdown } from '../useCountdown'
import { QrIcon, StarIcon } from './Icons'
import { PillButton } from './Panel'
import { PassBarcode } from './TicketCodes'

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

function PassCard({ pass, onOpen, onCancel }: { pass: Pass; onOpen: () => void; onCancel: () => void }) {
  const left = useCountdown(pass.startsAt, 30_000)
  const soon = left.days === 0
  return (
    <article className="flex overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="relative min-w-0 flex-1 p-5">
        <img src={pass.image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
        <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/90 to-surface/40" aria-hidden="true" />
        <div className="relative">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-2xl tracking-wide text-white">{pass.title}</h3>
            <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${soon ? 'bg-signal text-white' : 'bg-line/60 text-zinc-300'}`}>
              Starts in {formatTimeLeft(left)}
            </span>
          </div>
          <p className="mt-1 text-sm text-mute">{pass.venue}, {pass.seat}</p>
          <p className="text-sm text-mute">{dateFormat.format(pass.startsAt)}</p>
          {pass.perk && (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-signal/40 bg-signal/10 px-2.5 py-0.5 text-xs font-semibold text-signal">
              <StarIcon className="h-3.5 w-3.5" />
              {pass.perk}
            </p>
          )}
        </div>
      </div>
      {/* The tear-off stub. */}
      <div className="flex w-36 shrink-0 flex-col items-center justify-center gap-3 border-l border-dashed border-line bg-line/60 p-4">
        <PassBarcode code={pass.id} />
        <PillButton onClick={onOpen} aria-label={`Show the QR code for ${pass.title}`}>
          <QrIcon className="h-4 w-4" />
          Scan QR
        </PillButton>
        <button type="button" onClick={onCancel} className="text-xs font-semibold text-mute underline-offset-4 hover:text-signal hover:underline">
          Cancel booking
        </button>
      </div>
    </article>
  )
}

interface ActivePassesProps {
  passes: Pass[]
  onOpen: (pass: Pass) => void
  onCancel: (pass: Pass) => void
  onDiscover: () => void
}

/** Booked tickets for upcoming events, soonest first. */
export function ActivePasses({ passes, onOpen, onCancel, onDiscover }: ActivePassesProps) {
  return (
    <section id="passes" aria-labelledby="passes-heading" className="scroll-mt-20">
      <h2 id="passes-heading" className="text-xl font-bold text-white">Your active passes</h2>
      {passes.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-line bg-surface p-6 text-mute">
          No upcoming tickets.{' '}
          <button type="button" onClick={onDiscover} className="font-semibold text-signal underline-offset-4 hover:underline">
            Find an event
          </button>{' '}
          to book one.
        </p>
      ) : (
        <div className="mt-4 grid gap-4 2xl:grid-cols-2">
          {passes.map((pass) => (
            <PassCard key={pass.id} pass={pass} onOpen={() => onOpen(pass)} onCancel={() => onCancel(pass)} />
          ))}
        </div>
      )}
    </section>
  )
}
