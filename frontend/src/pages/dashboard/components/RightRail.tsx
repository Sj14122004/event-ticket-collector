import { useNavigate } from 'react-router'
import { listCities, listMySplits, nearbyVenues, rupees } from '../../../services/api'
import { useDashboard } from '../dashboardContext'
import type { Pass } from '../passes'
import { dashboardPath, type SectionId } from '../sections'
import { useLoad } from '../useLoad'
import { GiftIcon, PinIcon, UsersIcon, WalletIcon } from './Icons'
import { Panel, PillButton } from './Panel'
import { PassBarcode, PassQrCode } from './TicketCodes'

interface RightRailProps {
  pass?: Pass
  onOpenPass: () => void
  /** The page being shown, whose panel is then left out here. */
  hide?: SectionId
}

/** Wallet, bill splits, rewards progress and venues near the user's city. */
export function RightRail({ pass, onOpenPass, hide }: RightRailProps) {
  const navigate = useNavigate()
  return (
    <div className="space-y-4">
      <Panel title="Your wallet" icon={<WalletIcon className="h-4 w-4" />}>
        {pass ? (
          <>
            <button
              type="button"
              onClick={onOpenPass}
              aria-label={`Show the QR code for ${pass.title}`}
              className="flex w-full items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-signal-deep via-signal to-signal-deep p-4 hover:brightness-110"
            >
              <PassBarcode code={pass.id} className="h-14 w-24" />
              <PassQrCode code={pass.id} className="h-20 w-20" />
            </button>
            <p className="mt-3 text-center text-sm text-mute">
              Next up: <strong className="text-ink">{pass.title}</strong>
            </p>
          </>
        ) : (
          <p className="text-sm text-mute">Passes for your bookings show up here.</p>
        )}
      </Panel>

      {hide !== 'squad' && <SquadPanel onOpen={() => navigate(dashboardPath('squad'))} />}
      {hide !== 'rewards' && <RewardsPanel />}
      <NearbyPanel />
    </div>
  )
}

/** The user's bill splits at a glance, with the way into the Squad page. */
export function SquadPanel({ onOpen }: { onOpen: () => void }) {
  const splits = useLoad(listMySplits)
  const mine = splits.data ?? []
  const next = mine[0]
  return (
    <Panel title="Squad and friends" icon={<UsersIcon className="h-4 w-4" />}>
      {next ? (
        <>
          <div className="flex justify-center -space-x-2">
            {next.members.map((member, index) => (
              <span
                key={`${member.firstName}-${index}`}
                title={member.firstName}
                className={`grid h-10 w-10 place-items-center rounded-full border-2 border-surface text-sm font-bold ${index % 2 ? 'bg-ink text-stage' : 'bg-signal text-white'}`}
              >
                {member.firstName[0]}
              </span>
            ))}
          </div>
          <p className="mt-2 text-center text-sm text-mute">
            {next.members.length} of {next.seats} splitting {next.event.name}, {rupees(next.shareEach)} each
            {mine.length > 1 ? `. ${mine.length - 1} more ${mine.length === 2 ? 'split' : 'splits'}.` : '.'}
          </p>
        </>
      ) : (
        <p className="text-center text-sm text-mute">Split a booking with people going to the same event.</p>
      )}
      <PillButton className="mt-3 w-full" onClick={onOpen}>
        Split the bill
      </PillButton>
    </Panel>
  )
}

/** Points towards the next tier. */
export function RewardsPanel() {
  const { rewards } = useDashboard()
  const data = rewards.data
  if (!data) {
    return (
      <Panel title="Rewards" icon={<GiftIcon className="h-4 w-4" />}>
        <p className="text-sm text-mute">{rewards.error || 'Loading…'}</p>
      </Panel>
    )
  }
  const target = data.nextTier?.at ?? data.points
  const progress = target === 0 ? 100 : Math.min(100, Math.round((data.points / target) * 100))
  return (
    <Panel title="Rewards" icon={<GiftIcon className="h-4 w-4" />}>
      <p className="flex items-baseline justify-between text-sm text-zinc-300">
        <span>{data.tier} tier</span>
        <span className="tabular-nums text-ink">
          <strong>{data.points.toLocaleString()}</strong>
          {data.nextTier && ` / ${data.nextTier.at.toLocaleString()}`} points
        </span>
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-stage" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to the next tier">
        <div className="h-full rounded-full bg-gradient-to-r from-signal-deep to-signal" style={{ width: `${progress}%` }} />
      </div>
      <p className="mt-2 text-sm text-mute">
        {data.nextTier ? `${data.nextTier.pointsToGo.toLocaleString()} points to ${data.nextTier.name}. ` : 'You’re at the top tier. '}
        Now: {data.perk}.
      </p>
      <p className="mt-2 text-xs text-zinc-500">1 point for every ₹10 you spend on tickets.</p>
    </Panel>
  )
}

/** The venues closest to the middle of the user's city. */
function NearbyPanel() {
  const { settings } = useDashboard()
  const city = settings.data?.city
  const venues = useLoad(async () => {
    const cities = await listCities()
    const centre = cities.find((c) => c.name === city) ?? cities[0]
    return centre ? { city: centre.name, venues: await nearbyVenues(centre, 3) } : { city: '', venues: [] }
  }, city ?? '')

  return (
    <Panel title={venues.data?.city ? `Venues in ${venues.data.city}` : 'Venues near you'} icon={<PinIcon className="h-4 w-4" />}>
      <ul className="space-y-3">
        {(venues.data?.venues ?? []).map((venue) => (
          <li key={venue.id} className="flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-signal/15 text-signal">
              <PinIcon className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-ink">{venue.name}</span>
              <span className="block text-xs text-zinc-500">
                {venue.area}, {venue.distanceKm} km from the centre
              </span>
            </span>
          </li>
        ))}
      </ul>
      {!city && <p className="mt-3 text-xs text-zinc-500">Set your city from the top bar to see venues near you.</p>}
    </Panel>
  )
}
