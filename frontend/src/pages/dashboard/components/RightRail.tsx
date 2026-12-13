import { loyalty, nearbyVenues, squad, type Pass } from '../../../data/dashboardData'
import { FlameIcon, GiftIcon, PinIcon, UsersIcon, WalletIcon } from './Icons'
import { Panel, PillButton } from './Panel'
import { PassBarcode, PassQrCode } from './TicketCodes'
import type { SectionId } from '../sections'

interface RightRailProps {
  pass: Pass
  onOpenPass: () => void
  onNotify: (message: string) => void
  /** The page being shown, whose panel is then left out here. */
  hide?: SectionId
}

/** Wallet, friends, rewards progress and venues nearby. */
export function RightRail({ pass, onOpenPass, onNotify, hide }: RightRailProps) {
  return (
    <div className="space-y-4">
      <Panel title="Your wallet" icon={<WalletIcon className="h-4 w-4" />}>
        <button
          type="button"
          onClick={onOpenPass}
          aria-label={`Show the QR code for ${pass.title}`}
          className="flex w-full items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-signal-deep via-signal to-signal-deep p-4 hover:brightness-110"
        >
          <PassBarcode code={pass.id} className="h-14 w-24" />
          <PassQrCode code={pass.id} className="h-20 w-20" />
        </button>
        <p className="mt-3 rounded-lg border border-signal/30 bg-signal/10 px-3 py-2 text-center text-sm font-semibold text-signal">Free welcome drink included</p>
      </Panel>

      {hide !== 'squad' && <SquadPanel onNotify={onNotify} />}
      {hide !== 'rewards' && <RewardsPanel />}

      <Panel title="Venues near you" icon={<PinIcon className="h-4 w-4" />}>
        <ul className="space-y-3">
          {nearbyVenues.map((venue) => (
            <li key={venue.name} className="flex items-center gap-3">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-signal/15 text-signal">
                <PinIcon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{venue.name}</span>
                <span className="block text-xs text-zinc-500">{venue.area}, {venue.distanceKm} km</span>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  )
}

/** Friends going to tonight's event. */
export function SquadPanel({ onNotify }: { onNotify: (message: string) => void }) {
  return (
    <Panel title="Squad and friends" icon={<UsersIcon className="h-4 w-4" />}>
      <div className="flex justify-center -space-x-2">
        {squad.friends.map((friend) => (
          <span key={friend.name} title={friend.name} className={`grid h-10 w-10 place-items-center rounded-full border-2 border-surface text-sm font-bold ${friend.color}`}>
            {friend.name[0]}
          </span>
        ))}
      </div>
      <p className="mt-2 text-center text-sm text-mute">
        {squad.friends.length} friends are going to {squad.event} tonight
      </p>
      <PillButton className="mt-3 w-full" onClick={() => onNotify('Splitting the bill is coming soon.')}>Split the bill</PillButton>
    </Panel>
  )
}

/** Points towards the next tier, and the streak. */
export function RewardsPanel() {
  const progress = Math.round((loyalty.points / loyalty.nextTierAt) * 100)
  return (
    <Panel title="Rewards" icon={<GiftIcon className="h-4 w-4" />}>
      <p className="flex items-baseline justify-between text-sm text-zinc-300">
        <span>{loyalty.tier} tier</span>
        <span className="tabular-nums text-ink">
          <strong>{loyalty.points.toLocaleString()}</strong> / {loyalty.nextTierAt.toLocaleString()} points
        </span>
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-stage" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to the next tier">
        <div className="h-full rounded-full bg-gradient-to-r from-signal-deep to-signal" style={{ width: `${progress}%` }} />
      </div>
      <p className="mt-2 text-sm text-mute">{loyalty.nextTierAt - loyalty.points} points to Diamond. Now: {loyalty.perk}.</p>
      <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-signal">
        <FlameIcon className="h-4 w-4" />
        {loyalty.streakDays}-day streak, keep it going
      </p>
    </Panel>
  )
}
