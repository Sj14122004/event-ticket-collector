import { enterContest, getPerks, type Perks } from '../../../services/api'
import { useCountdown } from '../useCountdown'
import { useLoad } from '../useLoad'
import { CopyIcon } from './Icons'
import { PillButton } from './Panel'

const pad = (value: number) => String(value).padStart(2, '0')

/** Three live offers, each colour-coded by kind: signal for draws, signal for meet & greets, signal for discounts. */
export function PerksRow({ onNotify, onBrowseDeals }: { onNotify: (message: string) => void; onBrowseDeals: () => void }) {
  const perks = useLoad(getPerks)
  if (perks.error) return <p role="alert" className="text-signal">{perks.error}</p>
  if (!perks.data) return <p className="text-mute">Loading perks…</p>
  return <PerkCards perks={perks.data} onChange={perks.setData} onNotify={onNotify} onBrowseDeals={onBrowseDeals} />
}

interface PerkCardsProps {
  perks: Perks
  onChange: (perks: Perks) => void
  onNotify: (message: string) => void
  onBrowseDeals: () => void
}

function PerkCards({ perks, onChange, onNotify, onBrowseDeals }: PerkCardsProps) {
  const left = useCountdown(perks.draw.closesAt)
  const FLASH_CODE = perks.offer.code
  const drawEntered = perks.draw.entered
  const raffleEntered = perks.raffle.entered

  async function enter(contest: 'draw' | 'raffle', message: string) {
    try {
      onChange(await enterContest(contest))
      onNotify(message)
    } catch (error) {
      onNotify((error as Error).message)
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(FLASH_CODE)
      onNotify(`Code ${FLASH_CODE} copied.`)
    } catch {
      onNotify(`Use code ${FLASH_CODE} at checkout.`)
    }
  }

  return (
    <section id="perks" aria-labelledby="perks-heading" className="scroll-mt-20">
      <h2 id="perks-heading" className="text-xl font-bold text-white">Perks, contests and discounts</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <article className="flex flex-col rounded-2xl border border-signal/40 bg-gradient-to-br from-signal/15 via-surface to-surface p-5">
          <p className="text-sm font-semibold text-signal">Weekly lucky draw</p>
          <h3 className="mt-3 text-xl font-bold leading-snug text-white">Win 2 VIP passes to Neon Tides Live</h3>
          <p className="mt-3 text-sm text-mute">Draw closes in</p>
          <p className="mt-1 flex gap-1.5 font-semibold tabular-nums text-ink" aria-label={`${left.days} days ${left.hours} hours ${left.minutes} minutes`}>
            {left.days > 0 && <span className="rounded bg-stage px-1.5 py-0.5">{left.days}d</span>}
            <span className="rounded bg-stage px-1.5 py-0.5">{pad(left.hours)}h</span>
            <span className="rounded bg-stage px-1.5 py-0.5">{pad(left.minutes)}m</span>
            <span className="rounded bg-stage px-1.5 py-0.5">{pad(left.seconds)}s</span>
          </p>
          <div className="mt-auto pt-5">
            <PillButton tone="red" disabled={drawEntered} onClick={() => enter('draw', 'You’re in the draw. Good luck!')}>
              {drawEntered ? 'Entered' : 'Enter now, 1 free entry'}
            </PillButton>
            <p className="mt-2 text-xs text-zinc-500">
              {perks.draw.entries > 0 ? `You have ${perks.draw.entries} ${perks.draw.entries === 1 ? 'entry' : 'entries'} this week. ` : ''}
              Every ticket you book adds 5 entries.
            </p>
          </div>
        </article>

        <article className="relative flex flex-col overflow-hidden rounded-2xl border border-signal/40 bg-surface p-5">
          <img src="/images/events/concert.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/80 to-signal/20" aria-hidden="true" />
          <div className="relative flex flex-1 flex-col">
            <p className="text-sm font-semibold text-signal">Meet & greet, golden ticket</p>
            <h3 className="mt-3 text-xl font-bold leading-snug text-white">Meet Neon Tides backstage</h3>
            <p className="mt-2 text-sm text-zinc-300">One entry a week. Winners are picked when the draw closes.</p>
            <div className="mt-auto pt-5">
              <PillButton tone="red" disabled={raffleEntered} onClick={() => enter('raffle', 'You’re in the photo-op raffle.')}>
                {raffleEntered ? 'Entered' : 'Enter photo-op raffle'}
              </PillButton>
            </div>
          </div>
        </article>

        <article className="flex flex-col rounded-2xl border border-signal/40 bg-gradient-to-br from-signal/15 via-surface to-surface p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-signal">Flash offer</p>
            <p className="text-xs font-semibold text-signal">Ends Sunday</p>
          </div>
          <h3 className="mt-3 text-xl font-bold leading-snug text-white">{perks.offer.percentOff}% off any booking this week</h3>
          <button
            type="button"
            onClick={copyCode}
            className="mt-3 inline-flex w-fit items-center gap-2 rounded-md border border-dashed border-signal/50 px-2 py-1 text-sm font-semibold text-signal hover:bg-signal/10"
            aria-label={`Copy code ${FLASH_CODE}`}
          >
            {FLASH_CODE}
            <CopyIcon className="h-4 w-4" />
          </button>
          <div className="mt-auto pt-5">
            <PillButton tone="red" onClick={onBrowseDeals}>Browse deals</PillButton>
          </div>
        </article>
      </div>
    </section>
  )
}
