/**
 * An example ticket stub that shows visitors what a booking on Encore looks like.
 * The perforation is drawn with two cut-out circles and a dashed rule.
 */
export function TicketPreview() {
  return (
    <figure className="relative w-full max-w-sm rotate-2 text-white" aria-label="Example booking">
      <div className="rounded-2xl bg-charcoal p-6 shadow-[0_30px_80px_-20px_rgba(239,35,60,0.55)]">
        <div className="flex items-start justify-between">
          <p className="text-xs font-bold text-signal">Booking confirmed</p>
          <p className="text-xs text-zinc-400">Ticket</p>
        </div>
        <p className="mt-3 font-display text-4xl leading-none">MIDNIGHT ECHOES</p>
        <p className="mt-2 text-sm text-zinc-400">Riverside Arena, Hall B</p>

        <dl className="mt-6 grid grid-cols-3 gap-3 text-sm">
          <div>
            <dt className="text-xs text-zinc-400">Date</dt>
            <dd className="font-bold">Sat 14 Mar</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-400">Doors</dt>
            <dd className="font-bold">7:30 pm</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-400">Tickets</dt>
            <dd className="font-bold">2</dd>
          </div>
        </dl>
      </div>

      {/* Perforated tear line */}
      <div className="relative -my-px h-0 bg-charcoal">
        <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-stage" />
        <span className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-stage" />
        <span className="absolute inset-x-5 top-0 border-t-2 border-dashed border-zinc-600" />
      </div>

      <div className="flex items-center justify-between rounded-2xl bg-charcoal px-6 py-5">
        <div>
          <p className="text-xs text-zinc-400">Total paid</p>
          <p className="font-display text-3xl">₹3,000</p>
        </div>
        <p className="text-right text-xs text-zinc-400">Cancel any time<br />before doors open</p>
      </div>
    </figure>
  )
}
