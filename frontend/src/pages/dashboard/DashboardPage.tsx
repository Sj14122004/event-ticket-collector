import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, NavLink, useNavigate, useParams, useSearchParams } from 'react-router'
import { useCurrentUser } from '../../components/currentUser'
import { abandonPayment, getRewards, getSettings, listMyBookings, syncPayment, type Theme } from '../../services/api'
import { PassDialog } from './components/PassDialog'
import { ChatAssistant } from './components/ChatAssistant'
import { PerksRow } from './components/PerksRow'
import { RewardsPanel, RightRail } from './components/RightRail'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { DashboardContext, type DashboardData } from './dashboardContext'
import { upcomingPasses, type Pass } from './passes'
import { AnalyticsSection } from './sections/AnalyticsSection'
import { ClubsSection } from './sections/ClubsSection'
import { DiscoverSection } from './sections/DiscoverSection'
import { SavedSection } from './sections/SavedSection'
import { SettingsSection } from './sections/SettingsSection'
import { SquadSection } from './sections/SquadSection'
import { TicketsSection } from './sections/TicketsSection'
import { dashboardPath, isSectionId, navItems, type SectionId } from './sections'
import { useLoad } from './useLoad'

const NOTICE_MS = 3500

/** "dark" or "light": "system" follows the device. */
function useResolvedTheme(theme: Theme = 'dark'): 'dark' | 'light' {
  const query = '(prefers-color-scheme: light)'
  const [deviceLight, setDeviceLight] = useState(() => window.matchMedia?.(query).matches ?? false)
  useEffect(() => {
    const media = window.matchMedia?.(query)
    if (!media) return
    const onChange = () => setDeviceLight(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  return theme === 'system' ? (deviceLight ? 'light' : 'dark') : theme
}

/**
 * Where people land after logging in (only reachable signed in, see RequireAuth). Each sidebar
 * option is its own page at /dashboard/<section>, all on the live API.
 */
export default function DashboardPage() {
  const user = useCurrentUser()
  const navigate = useNavigate()
  const { section = '' } = useParams()
  const [search, setSearch] = useState('')
  const [openPass, setOpenPass] = useState<Pass | null>(null)
  const [notice, setNotice] = useState('')
  const [bellKey, setBellKey] = useState(0)

  const bookings = useLoad(listMyBookings)
  const settings = useLoad(getSettings)
  const rewards = useLoad(getRewards)
  const theme = useResolvedTheme(settings.data?.theme)

  const notify = useCallback((message: string) => {
    setNotice(message)
    // Most actions that deserve a message can also add a notification.
    setBellKey((key) => key + 1)
  }, [])

  const data: DashboardData = useMemo(
    () => ({
      bookings,
      settings,
      rewards,
      notify,
      refreshAfterBooking: () => {
        bookings.reload()
        rewards.reload()
      },
    }),
    [bookings, settings, rewards, notify],
  )

  usePaymentReturn(notify, data.refreshAfterBooking)

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  // /dashboard, and any unknown section, opens Discover.
  if (!isSectionId(section)) return <Navigate to={dashboardPath('discover')} replace />

  const passes = upcomingPasses(bookings.data)
  const next = passes[0]
  const discover = () => navigate(dashboardPath('discover'))

  // Searching shows the results on the Discover page.
  function handleSearch(value: string) {
    setSearch(value)
    if (value.trim() && section !== 'discover') navigate(dashboardPath('discover'))
  }

  function renderSection(id: SectionId) {
    switch (id) {
      case 'discover':
        return <DiscoverSection search={search} onClearSearch={() => setSearch('')} />
      case 'clubs':
        return <ClubsSection />
      case 'tickets':
        return <TicketsSection onOpen={setOpenPass} onDiscover={discover} />
      case 'saved':
        return <SavedSection onDiscover={discover} />
      case 'perks':
        return <PerksRow onNotify={notify} onBrowseDeals={discover} />
      case 'rewards':
        return (
          <div className="max-w-xl">
            <RewardsPanel />
          </div>
        )
      case 'squad':
        return <SquadSection />
      case 'analytics':
        return <AnalyticsSection onDiscover={discover} />
      case 'settings':
        return <SettingsSection />
    }
  }

  // Squad, analytics and settings use the full width.
  const wide = section === 'squad' || section === 'analytics' || section === 'settings'

  return (
    <DashboardContext.Provider value={data}>
      <div className="dashboard min-h-screen bg-stage text-ink" data-theme={theme}>
        <TopBar user={user} search={search} onSearch={handleSearch} bellKey={bellKey} />

        {/* Below 1024px there is no sidebar: the same options scroll sideways under the top bar. */}
        <nav aria-label="Dashboard" className="flex gap-2 overflow-x-auto border-b border-line px-4 py-2.5 lg:hidden">
          {navItems
            .filter((item) => item.to)
            .map((item) => (
              <NavLink
                key={item.label}
                to={item.to as string}
                end
                className={({ isActive }) =>
                  `shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ${isActive ? 'bg-signal text-white' : 'border border-line text-mute hover:text-ink'}`
                }
              >
                {item.label}
              </NavLink>
            ))}
        </nav>

        <div className="flex">
          <Sidebar nextPass={next} onOpenPass={() => next && setOpenPass(next)} />
          <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
            <div className={`grid gap-8 ${wide ? '' : 'xl:grid-cols-[minmax(0,1fr)_300px]'}`}>
              <div key={section} className="step-in-forward min-w-0">
                <h1 className="sr-only">{navItems.find((item) => item.to === dashboardPath(section))?.label}</h1>
                {renderSection(section)}
              </div>
              {!wide && <RightRail pass={next} onOpenPass={() => next && setOpenPass(next)} hide={section} />}
            </div>
          </main>
        </div>

        {openPass && <PassDialog pass={openPass} onClose={() => setOpenPass(null)} />}
        <ChatAssistant />

        <p
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-1/2 z-40 -translate-x-1/2 rounded-lg border border-line bg-line px-4 py-2.5 text-sm text-ink shadow-lg transition-opacity ${notice ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        >
          {notice}
        </p>
      </div>
    </DashboardContext.Provider>
  )
}

const PAYMENT_CHECKS = 6
const PAYMENT_CHECK_MS = 2000

/**
 * Stripe sends buyers back with ?paid=<booking> (paid) or ?unpaid=<booking> (left without paying).
 * Confirms the first, waiting a few seconds if Stripe is still finishing, and releases the seats for the second.
 */
function usePaymentReturn(notify: (message: string) => void, refresh: () => void) {
  const [params, setParams] = useSearchParams()
  const paid = params.get('paid')
  const unpaid = params.get('unpaid')
  // Each return is handled once, even though clearing the address re-renders (and StrictMode runs effects twice).
  const handled = useRef(new Set<string>())

  useEffect(() => {
    const bookingId = paid ?? unpaid
    if (!bookingId || handled.current.has(bookingId)) return
    handled.current.add(bookingId)
    setParams({}, { replace: true })

    async function confirm(id: string) {
      for (let check = 0; check < PAYMENT_CHECKS; check++) {
        const booking = await syncPayment(id)
        if (booking.status === 'confirmed') {
          notify(`Payment received. You’re going to ${booking.event.name}! Pass code ${booking.passCode}.`)
          refresh()
          return
        }
        if (booking.status !== 'pending') {
          notify('That payment didn’t go through, so the seats were released. Try booking again.')
          return
        }
        await new Promise((resolve) => setTimeout(resolve, PAYMENT_CHECK_MS))
      }
      notify('Your payment is still processing. Your ticket will appear here once Stripe confirms it.')
    }

    const work = paid ? confirm(bookingId) : abandonPayment(bookingId).then(() => notify('Payment cancelled. Your held seats are back on sale.'))
    work.catch((error: Error) => notify(error.message))
    // Runs once per return from Stripe; the ids are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paid, unpaid])
}
