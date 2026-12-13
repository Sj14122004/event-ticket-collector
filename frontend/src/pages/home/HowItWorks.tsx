/** Booking really is a sequence, so these steps are numbered. */
const steps = [
  { title: 'Find an event', body: 'Browse what is coming up, or search by name, venue, category, date range or price.' },
  { title: 'Choose your tickets', body: 'Pick how many seats you want. You will see the total before you book.' },
  { title: 'Book', body: 'Your seats are held for you the moment the booking is confirmed.' },
  { title: 'Manage it', body: 'All your bookings live under My Bookings. Plans changed? Cancel before the event starts.' },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" className="border-t border-line bg-stage py-24">
      <div className="mx-auto max-w-6xl px-6">
        <h2 className="font-display text-5xl text-ink md:text-6xl">FROM BROWSING TO BOOKED</h2>
        <ol className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <li key={step.title} className="border-l-2 border-signal pl-5">
              <p className="font-display text-4xl text-signal">{index + 1}</p>
              <h3 className="mt-3 text-lg font-bold text-ink">{step.title}</h3>
              <p className="mt-2 leading-relaxed text-mute">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
