import { useRef, useState } from 'react'
import { findShowcaseEvent, showcaseEvents } from '../../data/showcaseEvents'
import { AuthCard } from './AuthCard'
import { EventOrbit } from './orbit/EventOrbit'
import type { AuthMode } from './types'

const DEFAULT_TAGLINE = 'Your next unforgettable night starts here.'

/**
 * Login / sign-up page: a floating auth card centred inside a full-screen 3D ring of events
 * (768px and up). Below 768px the ring is removed and a single static image sits above the card.
 */
export default function AuthPage({ initialMode }: { initialMode: AuthMode }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)

  const featured = findShowcaseEvent(hoveredId ?? selectedId)
  const tagline = featured ? `Your seat at ${featured.title} is waiting.` : DEFAULT_TAGLINE

  return (
    <div className="auth-page relative min-h-screen bg-white text-zinc-900 md:bg-charcoal">
      <img
        src="/images/events/concert.webp"
        alt=""
        width={640}
        height={360}
        className="h-32 w-full object-cover md:hidden"
      />

      {/* The card floats above the ring; the wrapper lets the pointer through to the cards around it. */}
      <main className="relative z-10 flex justify-center px-5 pb-12 pt-8 md:pointer-events-none md:min-h-screen md:items-center md:py-10">
        <div ref={cardRef} className="w-full max-w-md md:pointer-events-auto">
          <AuthCard initialMode={initialMode} tagline={tagline} />
        </div>
      </main>

      <aside
        aria-label="Upcoming events"
        className="fixed inset-0 z-0 hidden overflow-hidden bg-[radial-gradient(ellipse_at_50%_50%,#2b2b32_0%,#1c1c21_55%,#131317_100%)] md:block"
      >
        <EventOrbit
          events={showcaseEvents}
          selectedId={selectedId}
          safeZoneRef={cardRef}
          onHover={setHoveredId}
          onSelect={setSelectedId}
        />
        <p className="pointer-events-none absolute inset-x-0 top-5 text-center text-sm text-white/55">
          Hover or tab through the cards to see what’s on.
        </p>
      </aside>
    </div>
  )
}
