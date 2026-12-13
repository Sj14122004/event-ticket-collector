/** Answers to the questions people ask before booking. Each answer matches a rule the system enforces. */
const questions = [
  {
    q: 'Do I need an account?',
    a: 'Yes. Create a free account to see upcoming events and book tickets. It keeps your bookings in one place.',
  },
  {
    q: 'How many tickets can I book at once?',
    a: 'Any whole number from 1 up to the seats still available for that event.',
  },
  {
    q: 'Can I cancel a booking?',
    a: 'Yes, from My Bookings, any time before the event starts. The seats go back on sale. A cancelled booking can’t be cancelled again.',
  },
  {
    q: 'What if the ticket price changes after I book?',
    a: 'Nothing changes for you. Your total is fixed at the price on the day you booked.',
  },
  {
    q: 'Why can’t I book some events?',
    a: 'The Book button is turned off when an event is sold out or has already started.',
  },
  {
    q: 'How do I list my own event?',
    a: 'Events are published by organiser accounts. Get in touch and we’ll set one up for you.',
  },
]

export function Faq() {
  return (
    <section id="faq" className="border-t border-line bg-stage py-24">
      <div className="mx-auto grid max-w-6xl gap-14 px-6 lg:grid-cols-[1fr_1.4fr]">
        <h2 className="font-display text-5xl text-ink md:text-6xl">QUESTIONS BEFORE YOU BOOK</h2>
        <div className="divide-y divide-line border-y border-line">
          {questions.map(({ q, a }) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-bold text-ink [&::-webkit-details-marker]:hidden">
                {q}
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-signal transition-transform group-open:rotate-45 motion-reduce:transition-none"
                  aria-hidden="true"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 max-w-xl leading-relaxed text-mute">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
