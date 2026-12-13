/** Plain-language versions of the booking rules the system enforces. */
const promises = [
  { title: 'The price you see is the price you pay', body: 'Your total is fixed when you book, even if the ticket price changes later.' },
  { title: 'No overselling', body: 'You can only book seats that are actually available. Sold-out events say so.' },
  { title: 'Cancel with your seats returned', body: 'Cancel a booking any time before the event starts and the seats go back on sale.' },
  { title: 'Only you can touch your bookings', body: 'Your bookings are tied to your account. Nobody else can cancel them.' },
]

export function Promises() {
  return (
    <section className="bg-stage py-24">
      <div className="mx-auto grid max-w-6xl gap-14 px-6 lg:grid-cols-[1fr_1.4fr]">
        <h2 className="font-display text-5xl text-ink md:text-6xl">BOOK WITHOUT SECOND-GUESSING</h2>
        <dl className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
          {promises.map((promise) => (
            <div key={promise.title}>
              <dt className="text-lg font-bold text-ink">{promise.title}</dt>
              <dd className="mt-2 leading-relaxed text-mute">{promise.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
