import { getAnalytics, rupees, type Analytics } from '../../../services/api'
import { useLoad } from '../useLoad'

const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit' })
const monthLabel = (month: string) => monthFormat.format(new Date(`${month}-01T00:00:00`))

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <p className="text-sm text-mute">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-white">{value}</p>
    </div>
  )
}

/** Spend per month: one series, so one hue and no legend; hover a bar for its numbers. */
function MonthlyChart({ months }: { months: Analytics['byMonth'] }) {
  const most = Math.max(...months.map((m) => m.spent), 1)
  return (
    <figure className="rounded-2xl border border-line bg-surface p-5">
      <figcaption className="text-sm font-semibold text-zinc-300">Spent per month</figcaption>
      <div className="mt-4 flex h-40 items-end gap-2 border-b border-line" aria-hidden="true">
        {months.map((m) => (
          <div key={m.month} className="group relative flex h-full flex-1 items-end justify-center">
            <div className="w-full max-w-10 rounded-t bg-signal transition-[filter] group-hover:brightness-125" style={{ height: `${Math.max(2, (m.spent / most) * 100)}%` }} />
            <span className="pointer-events-none absolute bottom-full mb-1 hidden whitespace-nowrap rounded-md border border-line bg-stage px-2 py-1 text-xs text-ink group-hover:block">
              {monthLabel(m.month)}: {rupees(m.spent)}, {m.tickets} {m.tickets === 1 ? 'ticket' : 'tickets'}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2 text-xs text-zinc-500" aria-hidden="true">
        {months.map((m) => (
          <span key={m.month} className="flex-1 text-center">{monthLabel(m.month)}</span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Spent per month</caption>
        <thead><tr><th>Month</th><th>Spent</th><th>Tickets</th></tr></thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.month}><td>{monthLabel(m.month)}</td><td>{rupees(m.spent)}</td><td>{m.tickets}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

/** Spend by category: each bar is named in text beside it, so one hue is enough. */
function CategoryChart({ categories }: { categories: Analytics['byCategory'] }) {
  const most = Math.max(...categories.map((c) => c.spent), 1)
  return (
    <figure className="rounded-2xl border border-line bg-surface p-5">
      <figcaption className="text-sm font-semibold text-zinc-300">By category</figcaption>
      <ul className="mt-4 space-y-3">
        {categories.map((c) => (
          <li key={c.category} title={`${c.tickets} ${c.tickets === 1 ? 'ticket' : 'tickets'}`}>
            <span className="flex justify-between text-sm">
              <span className="capitalize text-ink">{c.category}</span>
              <span className="tabular-nums text-mute">{rupees(c.spent)}</span>
            </span>
            <span className="mt-1 block h-2 rounded-full bg-stage" aria-hidden="true">
              <span className="block h-full rounded-full bg-signal" style={{ width: `${Math.max(2, (c.spent / most) * 100)}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

/** The user's own booking history in numbers. */
export function AnalyticsSection({ onDiscover }: { onDiscover: () => void }) {
  const analytics = useLoad(getAnalytics)
  if (analytics.error) return <p role="alert" className="text-signal">{analytics.error}</p>
  const data = analytics.data
  if (!data) return <p className="text-mute">Loading…</p>
  const { totals } = data

  return (
    <section aria-labelledby="analytics-heading">
      <h2 id="analytics-heading" className="text-xl font-bold text-white">Your analytics</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Tile label="Spent on tickets" value={rupees(totals.spent)} />
        <Tile label="Saved with codes" value={rupees(totals.saved)} />
        <Tile label="Tickets booked" value={String(totals.tickets)} />
        <Tile label="Bookings" value={String(totals.bookings)} />
        <Tile label="Coming up" value={String(totals.upcoming)} />
        <Tile label="Attended" value={String(totals.attended)} />
      </div>
      {totals.bookings === 0 ? (
        <p className="mt-6 rounded-2xl border border-line bg-surface p-6 text-mute">
          Charts appear after your first booking.{' '}
          <button type="button" onClick={onDiscover} className="font-semibold text-signal underline-offset-4 hover:underline">Find an event</button>.
        </p>
      ) : (
        <div className="mt-6 grid gap-4 xl:grid-cols-2">
          <MonthlyChart months={data.byMonth} />
          <CategoryChart categories={data.byCategory} />
        </div>
      )}
    </section>
  )
}
