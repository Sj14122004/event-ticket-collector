import { useEffect, useState } from 'react'
import { useCurrentUser } from '../../components/currentUser'
import { activePasses, recommendedEvents, type Pass } from '../../data/dashboardData'
import { ActivePasses } from './components/ActivePasses'
import { Hero } from './components/Hero'
import { PassDialog } from './components/PassDialog'
import { PerksRow } from './components/PerksRow'
import { Recommended } from './components/Recommended'
import { RightRail } from './components/RightRail'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'

const firstName = (name: string) => name.trim().split(/\s+/)[0]
const NOTICE_MS = 3500

/**
 * Where people land after logging in (only reachable signed in, see RequireAuth): tonight's
 * event, live perks, booked passes and recommendations. Content is sample data until the
 * events and bookings APIs exist.
 */
export default function DashboardPage() {
  const user = useCurrentUser()
  const [search, setSearch] = useState('')
  const [openPass, setOpenPass] = useState<Pass | null>(null)
  const [notice, setNotice] = useState('')
  const [tonight] = activePasses

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  return (
    <div className="dashboard min-h-screen bg-night text-zinc-200">
      <TopBar user={user} search={search} onSearch={setSearch} onNotify={setNotice} />
      <div className="flex">
        <Sidebar nextPass={tonight} onOpenPass={() => setOpenPass(tonight)} />
        <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
          <h1 className="mb-4 text-lg font-semibold text-zinc-300">Welcome back, {firstName(user.name)}</h1>
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0 space-y-9">
              <Hero firstName={firstName(user.name)} pass={tonight} onOpenPass={() => setOpenPass(tonight)} onNotify={setNotice} />
              <PerksRow
                onNotify={setNotice}
                onBrowseDeals={() => document.getElementById('recommended')?.scrollIntoView({ behavior: 'smooth' })}
              />
              <ActivePasses passes={activePasses} onOpen={setOpenPass} />
              <Recommended events={recommendedEvents} search={search} onClearSearch={() => setSearch('')} />
            </div>
            <RightRail pass={tonight} onOpenPass={() => setOpenPass(tonight)} onNotify={setNotice} />
          </div>
        </main>
      </div>

      {openPass && <PassDialog pass={openPass} onClose={() => setOpenPass(null)} />}

      <p
        role="status"
        aria-live="polite"
        className={`fixed bottom-5 left-1/2 z-40 -translate-x-1/2 rounded-lg border border-rim bg-panel-raised px-4 py-2.5 text-sm text-zinc-100 shadow-lg transition-opacity ${notice ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        {notice}
      </p>
    </div>
  )
}
