import { useEffect, useLayoutEffect, useRef, type FocusEvent, type RefObject } from 'react'
import type { ShowcaseEvent } from '../../../data/showcaseEvents'

/* ---------------------------------------------------------------------------
 * Ring geometry
 * The ring is a wide ellipse, rotated so its right end sits higher than its left.
 * Cards travel clockwise: forward across the upper right, down the right side,
 * behind the lower left of the auth card, then back up through the upper left.
 * ------------------------------------------------------------------------- */

/** In-screen rotation of the ellipse (radians). Positive lifts the right end. */
const RING_ROTATION = (16 * Math.PI) / 180
/** Point on the ring nearest the viewer: the upper right. Its opposite (lower left) is farthest. */
const NEAREST_ANGLE = (-25 * Math.PI) / 180
/** Perspective strength: smaller = bigger size difference between near and far cards. */
const PERSPECTIVE = 4.3
/** Keeps cards at mid-depth slightly under their base size so near cards only grow a little. */
const SCALE_NORMALISER = 0.92
/** Near cards drift slightly away from the centre and far cards towards it (parallax). */
const DEPTH_PARALLAX = 0.08

/* Motion */
const SECONDS_PER_REVOLUTION = 90
const PULSE_SECONDS = 3.6
/** How quickly the ring turns a keyboard-focused card to the front (higher = faster). */
const FOCUS_EASING = 4

/* Sizing and the safe zone around the auth card */
const MIN_CARD_WIDTH = 112
const MAX_CARD_WIDTH = 176
const SCREEN_EDGE_GAP = 18
const SAFE_ZONE_MARGIN = 28
/** Fraction of a card inside the safe zone at which it has fully faded out. */
const FADE_OVERLAP = 0.22

const COS_R = Math.cos(RING_ROTATION)
const SIN_R = Math.sin(RING_ROTATION)
const NEAREST_SCALE = (SCALE_NORMALISER * PERSPECTIVE) / (PERSPECTIVE - 1)

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}
/** Wraps an angle into (-π, π]. */
const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

interface ProjectedPoint {
  x: number
  y: number
  /** -1 = farthest from the viewer, 1 = nearest. */
  depth: number
  scale: number
}

interface EventOrbitProps {
  events: ShowcaseEvent[]
  selectedId: string | null
  /** The auth card: the orbit keeps a clear margin around this element. */
  safeZoneRef: RefObject<HTMLElement | null>
  onHover: (id: string | null) => void
  onSelect: (id: string) => void
}

/**
 * A slowly revolving, diagonally tilted 3D ring of event cards around the auth card.
 *
 * Positions are computed in a requestAnimationFrame loop and written straight to the DOM
 * (transforms and SVG attributes), so React never re-renders per frame. The loop only runs
 * on screens 768px and wider, and not at all with reduced motion (the ring is drawn once, still).
 */
export function EventOrbit({ events, selectedId, safeZoneRef, onHover, onSelect }: EventOrbitProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const cardRefs = useRef<(HTMLDivElement | null)[]>([])
  const dimRefs = useRef<(HTMLSpanElement | null)[]>([])
  const lineRefs = useRef<(SVGPathElement | null)[]>([])
  const pulseRefs = useRef<(SVGCircleElement | null)[]>([])

  const hoveredIndex = useRef<number | null>(null)
  const focusedIndex = useRef<number | null>(null)
  const selectedIndex = useRef(-1)
  /** Redraws immediately when the ring is not animating (reduced motion). */
  const redraw = useRef<() => void>(() => {})

  useEffect(() => {
    selectedIndex.current = events.findIndex((event) => event.id === selectedId)
    redraw.current()
  }, [events, selectedId])

  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const wideScreen = window.matchMedia('(min-width: 768px)')
    const count = events.length
    const spacing = (2 * Math.PI) / count

    const points: ProjectedPoint[] = events.map(() => ({ x: 0, y: 0, depth: 0, scale: 1 }))
    const fades = events.map(() => 1)
    const blurs = events.map(() => -1)

    // Card 0 starts at the nearest point, upper right.
    let angle = NEAREST_ANGLE
    let pulseClock = 0
    let frame = 0
    let lastTime = 0
    let animating = false

    let centreX = 0
    let centreY = 0
    let semiMajor = 0
    let semiMinor = 0
    let cardWidth = MAX_CARD_WIDTH
    let cardHeight = 0

    /** Fits the ring to the screen so even the nearest, largest card stays fully visible. */
    const measure = () => {
      const { width, height } = stage.getBoundingClientRect()
      centreX = width / 2
      centreY = height / 2

      cardWidth = clamp(width * 0.115, MIN_CARD_WIDTH, MAX_CARD_WIDTH)
      for (const card of cardRefs.current) {
        if (card) card.style.width = `${cardWidth}px`
      }
      cardHeight = cardRefs.current[0]?.offsetHeight ?? cardWidth * 0.8

      const parallax = 1 + DEPTH_PARALLAX
      semiMajor = Math.max(160, (width / 2 - SCREEN_EDGE_GAP - (NEAREST_SCALE * cardWidth) / 2) / (COS_R * parallax))
      const verticalRoom = height / 2 - SCREEN_EDGE_GAP - (cardHeight * SCALE_NORMALISER) / 2
      const minorSquared = (verticalRoom / parallax) ** 2 - (semiMajor * SIN_R) ** 2
      semiMinor = clamp(Math.sqrt(Math.max(minorSquared, 0)) / COS_R, semiMajor * 0.3, semiMajor * 0.7)

      svgRef.current?.setAttribute('viewBox', `0 0 ${width} ${height}`)
    }

    /** Screen position, depth and scale of the ring at parameter angle `theta`. */
    const project = (theta: number): ProjectedPoint => {
      const alongMajor = semiMajor * Math.cos(theta)
      const alongMinor = semiMinor * Math.sin(theta)
      const offsetX = alongMajor * COS_R + alongMinor * SIN_R
      const offsetY = -alongMajor * SIN_R + alongMinor * COS_R
      const depth = Math.cos(theta - NEAREST_ANGLE)
      const parallax = 1 + depth * DEPTH_PARALLAX
      return {
        x: centreX + offsetX * parallax,
        y: centreY + offsetY * parallax,
        depth,
        scale: (SCALE_NORMALISER * PERSPECTIVE) / (PERSPECTIVE - depth),
      }
    }

    /** The auth card's box plus a margin, in the same coordinates as the stage (the viewport). */
    const readSafeZone = () => {
      const rect = safeZoneRef.current?.getBoundingClientRect()
      if (!rect || rect.width === 0) return null
      return {
        left: rect.left - SAFE_ZONE_MARGIN,
        top: rect.top - SAFE_ZONE_MARGIN,
        right: rect.right + SAFE_ZONE_MARGIN,
        bottom: rect.bottom + SAFE_ZONE_MARGIN,
      }
    }

    /** `elapsed` is seconds since the last frame, or null to snap fades instantly (still ring). */
    const draw = (elapsed: number | null) => {
      const zone = readSafeZone()
      const fadeStep = elapsed === null ? 1 : 1 - Math.exp(-elapsed * 12)

      for (let i = 0; i < count; i++) {
        const point = project(angle + i * spacing)
        points[i] = point

        // Fade out cards that would touch the safe zone, so the form always has clear space.
        const halfW = (cardWidth * point.scale) / 2
        const halfH = (cardHeight * point.scale) / 2
        let overlap = 0
        if (zone) {
          const overlapW = Math.max(0, Math.min(point.x + halfW, zone.right) - Math.max(point.x - halfW, zone.left))
          const overlapH = Math.max(0, Math.min(point.y + halfH, zone.bottom) - Math.max(point.y - halfH, zone.top))
          overlap = (overlapW * overlapH) / (4 * halfW * halfH)
        }
        fades[i] += (1 - smoothstep(0, FADE_OVERLAP, overlap) - fades[i]) * fadeStep

        const active = i === hoveredIndex.current || i === focusedIndex.current || i === selectedIndex.current
        const card = cardRefs.current[i]
        if (card) {
          card.style.transform = `translate3d(${(point.x - cardWidth / 2).toFixed(2)}px, ${(point.y - cardHeight / 2).toFixed(2)}px, 0) scale(${point.scale.toFixed(4)})`
          card.style.zIndex = String(Math.round((point.depth + 1) * 50) + 1)
          card.style.opacity = fades[i].toFixed(3)
          card.style.pointerEvents = fades[i] > 0.4 ? '' : 'none'

          // Soften far cards slightly; quantised so the filter only changes a few times per pass.
          const blur = active || point.depth >= 0 ? 0 : Math.round(-point.depth * 6) / 5
          if (blur !== blurs[i]) {
            card.style.filter = blur ? `blur(${blur}px)` : ''
            blurs[i] = blur
          }
        }

        const dim = dimRefs.current[i]
        if (dim) dim.style.opacity = active ? '0' : ((1 - (point.depth + 1) / 2) * 0.55).toFixed(3)
      }

      // Each card joins only the next one, with a curve that follows the ring.
      for (let i = 0; i < count; i++) {
        const next = (i + 1) % count
        const from = points[i]
        const to = points[next]
        const mid = project(angle + i * spacing + spacing / 2)
        // Quadratic control point chosen so the curve passes through the ring's midpoint.
        const controlX = 2 * mid.x - (from.x + to.x) / 2
        const controlY = 2 * mid.y - (from.y + to.y) / 2
        const visibility = Math.max(fades[i], fades[next])
        const nearness = (mid.depth + 1) / 2

        const line = lineRefs.current[i]
        if (line) {
          line.setAttribute('d', `M${from.x.toFixed(1)} ${from.y.toFixed(1)}Q${controlX.toFixed(1)} ${controlY.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`)
          line.setAttribute('stroke-opacity', ((0.1 + nearness * 0.38) * visibility).toFixed(3))
        }

        const pulse = pulseRefs.current[i]
        if (pulse) {
          // Pulses run from card i to card i + 1: the direction the ring turns.
          const t = (pulseClock / PULSE_SECONDS + i / count) % 1
          const u = 1 - t
          pulse.setAttribute('cx', (u * u * from.x + 2 * u * t * controlX + t * t * to.x).toFixed(1))
          pulse.setAttribute('cy', (u * u * from.y + 2 * u * t * controlY + t * t * to.y).toFixed(1))
          const glow = animating ? Math.sin(Math.PI * t) * (0.35 + nearness * 0.65) * visibility : 0
          pulse.setAttribute('opacity', glow.toFixed(3))
        }
      }
    }

    const tick = (time: number) => {
      const elapsed = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0
      lastTime = time

      if (focusedIndex.current !== null) {
        // Turn the keyboard-focused card to the front so it is never hidden behind the form.
        const offset = wrapAngle(NEAREST_ANGLE - (angle + focusedIndex.current * spacing))
        angle += offset * (1 - Math.exp(-elapsed * FOCUS_EASING))
      } else if (hoveredIndex.current === null) {
        angle += (elapsed * 2 * Math.PI) / SECONDS_PER_REVOLUTION
      }
      pulseClock += elapsed
      draw(elapsed)
      frame = requestAnimationFrame(tick)
    }

    const start = () => {
      cancelAnimationFrame(frame)
      animating = false
      if (!wideScreen.matches) return // the orbit is hidden below 768px
      measure()
      if (reducedMotion.matches) {
        draw(null) // still ring, no animation
        return
      }
      animating = true
      lastTime = 0
      frame = requestAnimationFrame(tick)
    }

    redraw.current = () => {
      if (animating) return
      if (focusedIndex.current !== null) angle = NEAREST_ANGLE - focusedIndex.current * spacing
      draw(null)
    }

    const handleViewportChange = () => {
      measure()
      if (!animating) draw(null)
    }

    const resizeObserver = new ResizeObserver(handleViewportChange)
    resizeObserver.observe(stage)
    if (safeZoneRef.current) resizeObserver.observe(safeZoneRef.current)
    window.addEventListener('scroll', handleViewportChange, { passive: true })
    reducedMotion.addEventListener('change', start)
    wideScreen.addEventListener('change', start)
    start()

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      window.removeEventListener('scroll', handleViewportChange)
      reducedMotion.removeEventListener('change', start)
      wideScreen.removeEventListener('change', start)
    }
  }, [events, safeZoneRef])

  const handleEnter = (index: number) => {
    hoveredIndex.current = index
    onHover(events[index].id)
    redraw.current()
  }

  const handleLeave = () => {
    hoveredIndex.current = null
    onHover(null)
    redraw.current()
  }

  const handleFocus = (index: number, event: FocusEvent<HTMLButtonElement>) => {
    // Only keyboard focus turns the ring; a mouse click should not move the card away.
    if (event.currentTarget.matches(':focus-visible')) focusedIndex.current = index
    handleEnter(index)
  }

  const handleBlur = () => {
    focusedIndex.current = null
    handleLeave()
  }

  return (
    <div ref={stageRef} className="absolute inset-0">
      <svg ref={svgRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <radialGradient id="orbit-pulse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor="#ff8a98" />
            <stop offset="100%" stopColor="#d90429" stopOpacity="0" />
          </radialGradient>
        </defs>
        {events.map((event, i) => (
          <path
            key={event.id}
            ref={(el) => { lineRefs.current[i] = el }}
            fill="none"
            stroke="#ffffff"
            strokeWidth="1"
            strokeLinecap="round"
          />
        ))}
        {events.map((event, i) => (
          <circle key={event.id} ref={(el) => { pulseRefs.current[i] = el }} r="4" fill="url(#orbit-pulse)" opacity="0" />
        ))}
      </svg>

      {events.map((event, i) => {
        const selected = event.id === selectedId
        return (
          <div
            key={event.id}
            ref={(el) => { cardRefs.current[i] = el }}
            className="absolute left-0 top-0 will-change-transform"
          >
            <button
              type="button"
              aria-pressed={selected}
              aria-label={`${event.title}, ${event.category}`}
              onMouseEnter={() => handleEnter(i)}
              onMouseLeave={handleLeave}
              onFocus={(focusEvent) => handleFocus(i, focusEvent)}
              onBlur={handleBlur}
              onClick={() => onSelect(event.id)}
              className={`relative block w-full overflow-hidden rounded-[10px] border bg-[#24242a] text-left shadow-[0_22px_45px_-16px_rgba(0,0,0,0.9)] transition-[transform,border-color,filter] duration-300 ease-out hover:-translate-y-1.5 hover:brightness-110 focus-visible:-translate-y-1.5 focus-visible:brightness-110 ${
                selected ? '-translate-y-1.5 border-accent' : 'border-white/15 hover:border-white/35'
              }`}
            >
              <img src={event.image} alt="" width={320} height={180} draggable={false} decoding="async" className="aspect-video w-full object-cover" />
              <span className="block px-2.5 pb-2 pt-1.5">
                <span className="block truncate text-xs font-semibold text-white">{event.title}</span>
                <span className="block text-[11px] leading-tight text-white/60">{event.category}</span>
              </span>
              <span ref={(el) => { dimRefs.current[i] = el }} className="pointer-events-none absolute inset-0 bg-black transition-opacity duration-200" aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
