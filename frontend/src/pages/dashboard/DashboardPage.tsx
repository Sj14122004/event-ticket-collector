import { Link } from 'react-router'

/** Where people land after logging in or signing up. Blank for now apart from the way to account settings. */
export default function DashboardPage() {
  return (
    <main className="min-h-screen bg-white p-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-zinc-900">Dashboard</h1>
        <Link to="/account" className="text-sm font-semibold text-zinc-700 underline-offset-4 hover:text-red-700 hover:underline">
          Account settings
        </Link>
      </div>
    </main>
  )
}
