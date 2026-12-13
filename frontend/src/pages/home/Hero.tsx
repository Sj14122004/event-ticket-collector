import { ButtonLink } from '../../components/ButtonLink'
import { TicketPreview } from './TicketPreview'

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-stage pt-32 pb-24 md:pt-40 md:pb-32">
      {/* Stage lighting: two red cones and a warm wash, switched on once at page load. */}
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div className="spotlight absolute -top-20 left-[8%] h-[120%] w-[40%] bg-[conic-gradient(from_160deg_at_50%_0%,transparent_0deg,rgba(239,35,60,0.35)_20deg,transparent_40deg)] blur-2xl" />
        <div className="spotlight absolute -top-20 right-[5%] h-[120%] w-[45%] bg-[conic-gradient(from_165deg_at_50%_0%,transparent_0deg,rgba(255,255,255,0.12)_15deg,transparent_30deg)] blur-2xl [animation-delay:250ms]" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-stage to-transparent" />
      </div>

      <div className="mx-auto grid max-w-6xl items-center gap-16 px-6 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <h1 className="font-display text-[clamp(3rem,7.5vw,6.25rem)] leading-[0.92] text-ink">
            THE BEST SEAT<br />IN THE HOUSE<br />IS STILL FREE
          </h1>
          <p className="mt-8 max-w-xl text-lg leading-relaxed text-mute">
            Encore lists upcoming concerts, conferences, sports and theatre in one place.
            Search by name, venue, date or price, pick how many tickets you need, and book
            in a few taps.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <ButtonLink to="/register">Create a free account</ButtonLink>
            <ButtonLink to="/login" variant="ghost">Sign in</ButtonLink>
          </div>
        </div>

        <div className="flex justify-center lg:justify-end">
          <TicketPreview />
        </div>
      </div>
    </section>
  )
}
