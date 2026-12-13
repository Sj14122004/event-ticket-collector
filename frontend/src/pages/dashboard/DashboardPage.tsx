import { useEffect, useState } from 'react'
import { Navigate, NavLink, useNavigate, useParams } from 'react-router'
import { useCurrentUser } from '../../components/currentUser'
import { activePasses, recommendedEvents, type Pass } from '../../data/dashboardData'
import { ActivePasses } from './components/ActivePasses'
import { Hero } from './components/Hero'
import { PassDialog } from './components/PassDialog'
import { PerksRow } from './components/PerksRow'
import { Recommended } from './components/Recommended'
import { RewardsPanel, RightRail, SquadPanel } from './components/RightRail'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { dashboardPath, isSectionId, navItems, type SectionId } from './sections'

const firstName = (name: string) => name.trim().split(/\s+/)[0]
const NOTICE_MS = 3500

/**
 * Where people land after logging in (only reachable signed in, see RequireAuth). Each sidebar
 * option is its own page at /dashboard/<section>. Content is sample data until the events and
 * bookings APIs exist.
 */
export default function DashboardPage() {
  const user = useCurrentUser()
  const navigate = useNavigate()
  const { section = '' } = useParams()
  const [search, setSearch] = useState('')
  const [openPass, setOpenPass] = useState<Pass | null>(null)
  const [notice, setNotice] = useState('')
  const [tonight] = activePasses

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  if (!isSectionId(section)) return <Navigate to="/dashboard" replace />

  // Searching shows the results on the Discover page.
  function handleSearch(value: string) {
    setSearch(value)
    if (value.trim() && section !== 'discover') navigate(dashboardPath('discover'))
  }

  function renderSection(id: SectionId) {
    switch (id) {
      case '':
        return (
          <>
            <h1 className="mb-4 text-lg font-semibold text-zinc-300">Welcome back, {firstName(user.name)}</h1>
            <Hero firstName={firstName(user.name)} pass={tonight} onOpenPass={() => setOpenPass(tonight)} onNotify={setNotice} />
          </>
        )
      case 'discover':
        return <Recommended events={recommendedEvents} search={search} onClearSearch={() => setSearch('')} />
      case 'tickets':
        return <ActivePasses passes={activePasses} onOpen={setOpenPass} />
      case 'perks':
        return <PerksRow onNotify={setNotice} onBrowseDeals={() => navigate(dashboardPath('discover'))} />
      case 'rewards':
        return (
          <div className="max-w-xl">
            <RewardsPanel />
          </div>
        )
      case 'squad':
        return (
          <div className="max-w-xl">
            <SquadPanel onNotify={setNotice} />
          </div>
        )
    }
  }

  return (
    <div className="dashboard min-h-screen bg-stage text-ink">
      <TopBar user={user} search={search} onSearch={handleSearch} onNotify={setNotice} />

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
        <Sidebar nextPass={tonight} onOpenPass={() => setOpenPass(tonight)} />
        <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
            <div key={section} className="step-in-forward min-w-0">
              {section !== '' && <h1 className="sr-only">{navItems.find((item) => item.to === dashboardPath(section))?.label}</h1>}
              {renderSection(section)}
            </div>
            <RightRail pass={tonight} onOpenPass={() => setOpenPass(tonight)} onNotify={setNotice} hide={section} />
          </div>
        </main>
      </div>

      {openPass && <PassDialog pass={openPass} onClose={() => setOpenPass(null)} />}

      <p
        role="status"
        aria-live="polite"
        className={`fixed bottom-5 left-1/2 z-40 -translate-x-1/2 rounded-lg border border-line bg-line px-4 py-2.5 text-sm text-ink shadow-lg transition-opacity ${notice ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        {notice}
      </p>
    </div>
  )
}
