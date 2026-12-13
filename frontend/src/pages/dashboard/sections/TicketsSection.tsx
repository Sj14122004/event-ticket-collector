import { cancelBooking, rupees } from '../../../services/api'
import { ActivePasses } from '../components/ActivePasses'
import { useDashboard } from '../dashboardContext'
import { pastOrCancelled, upcomingPasses, type Pass } from '../passes'

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** Upcoming passes (cancellable until the show starts), then past and cancelled bookings. */
export function TicketsSection({ onOpen, onDiscover }: { onOpen: (pass: Pass) => void; onDiscover: () => void }) {
  const { bookings, notify, refreshAfterBooking } = useDashboard()
  const passes = upcomingPasses(bookings.data)
  const history = pastOrCancelled(bookings.data)

  async function cancel(pass: Pass) {
    if (!window.confirm(`Cancel your booking for ${pass.title}? Your seats go back on sale, and a paid booking is refunded.`)) return
    try {
      const { refund } = await cancelBooking(pass.bookingId)
      refreshAfterBooking()
      notify(
        refund
          ? `Cancelled. Your refund of ${rupees(refund.amount)} will reach your original payment method within ${refund.withinDays} days.`
          : `Cancelled. Your seats for ${pass.title} are back on sale.`,
      )
    } catch (error) {
      notify((error as Error).message)
    }
  }

  if (bookings.error) return <p role="alert" className="text-signal">{bookings.error}</p>
  if (!bookings.data) return <p className="text-mute">Loading your tickets…</p>

  return (
    <>
      <ActivePasses passes={passes} onOpen={onOpen} onCancel={cancel} onDiscover={onDiscover} />
      {history.length > 0 && (
        <section aria-labelledby="history-heading" className="mt-8">
          <h2 id="history-heading" className="text-lg font-bold text-white">Past and cancelled</h2>
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
            {history.map((booking) => (
              <li key={booking.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink">{booking.event.name}</span>
                  <span className="text-mute">
                    {dateFormat.format(booking.event.startsAt)}, {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}, {rupees(booking.totalPrice)}
                  </span>
                </span>
                <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${booking.status === 'cancelled' ? 'bg-line text-mute' : 'bg-signal/15 text-signal'}`}>
                  {booking.status === 'cancelled' ? 'Cancelled' : 'Attended'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
