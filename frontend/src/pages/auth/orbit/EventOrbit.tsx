import { useEffect, useLayoutEffect, useRef, type FocusEvent } from 'react'
import type { ShowcaseEvent } from '../../../data/showcaseEvents'

/* ---------------------------------------------------------------------------
 * Ring geometry
 * The ring is a wide ellipse, rotated so its right end sits higher than its left.
 * Cards travel clockwise: down the right side, along the front (behind the bottom of
 * the auth card), up the left side and back along the top.
 * The front of the ring is at the bottom, so the left and right sides sit at the same
 * depth and mirror each other: same card sizes, same gaps.
 * ------------------------------------------------------------------------- */

/** In-screen rotation of the ellipse (radians). Positive lifts the right end. */
const RING_ROTATION = (16 * Math.PI) / 180
/** Point on the ring nearest the viewer: the bottom. Its opposite (the top) is farthest. */
const NEAREST_ANGLE = Math.PI / 2
/**
 * Points sampled to measure the ring's length. Cards are spaced evenly along that length,
 * not by angle (equal angles bunch cards up at the tight left and right ends of the ellipse).
 * The length is counted in card sizes, so the gap between neighbours looks the same whether
 * they sit side by side or one above the other, and whether they are near or far.
 */
const ARC_SAMPLES = 720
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

/* Sizing */
const MIN_CARD_WIDTH = 112
const MAX_CARD_WIDTH = 176
/** Card width as a share of the screen: whichever of width or height gives the smaller card. */
const CARD_WIDTH_PER_SCREEN_WIDTH = 0.115
const CARD_WIDTH_PER_SCREEN_HEIGHT = 0.2
const SCREEN_EDGE_GAP = 18

const COS_R = Math.cos(RING_ROTATION)
const SIN_R = Math.sin(RING_ROTATION)
const NEAREST_SCALE = (SCALE_NORMALISER * PERSPECTIVE) / (PERSPECTIVE - 1)
const FULL_TURN = 2 * Math.PI

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
/** Wraps a fraction of a turn into [-0.5, 0.5]: the shortest way round. */
const wrapTurn = (turn: number) => turn - Math.round(turn)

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
export function EventOrbit({ events, selectedId, onHover, onSelect }: EventOrbitProps) {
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

    const points: ProjectedPoint[] = events.map(() => ({ x: 0, y: 0, depth: 0, scale: 1 }))
    const blurs = events.map(() => -1)

    /** How far the ring has turned, as a fraction of its on-screen length. Card i sits at progress + i / count. */
    let progress = 0
    /** arcLengths[k]: distance along the ring, in card sizes, from angle 0 to angle k / ARC_SAMPLES of a turn. */
    const arcLengths = new Float64Array(ARC_SAMPLES + 1)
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

    /** Fits the ring to the screen so every card, at its own size, stays fully visible. */
    const measure = () => {
      // A hidden or not-yet-laid-out stage measures 0×0; dividing by that size gave NaN positions.
      const box = stage.getBoundingClientRect()
      const width = Math.max(box.width, 2 * SCREEN_EDGE_GAP + 1)
      const height = Math.max(box.height, 2 * SCREEN_EDGE_GAP + 1)
      centreX = width / 2
      centreY = height / 2

      cardWidth = clamp(
        Math.min(width * CARD_WIDTH_PER_SCREEN_WIDTH, height * CARD_WIDTH_PER_SCREEN_HEIGHT),
        MIN_CARD_WIDTH,
        MAX_CARD_WIDTH,
      )
      for (const card of cardRefs.current) {
        if (card) card.style.width = `${cardWidth}px`
      }
      cardHeight = cardRefs.current[0]?.offsetHeight || cardWidth * 0.8

      // First guess: the left and right ends are at mid-depth; the bottom is nearest and largest.
      const roomX = width / 2 - SCREEN_EDGE_GAP
      const roomY = height / 2 - SCREEN_EDGE_GAP
      semiMajor = Math.max(160, (roomX - (SCALE_NORMALISER * cardWidth) / 2) / COS_R)
      const verticalRoom = (roomY - (NEAREST_SCALE * cardHeight) / 2) / (1 + DEPTH_PARALLAX)
      const minorSquared = verticalRoom ** 2 - (semiMajor * SIN_R) ** 2
      semiMinor = clamp(Math.sqrt(Math.max(minorSquared, 0)) / COS_R, semiMajor * 0.3, semiMajor * 0.7)

      // Then shrink the whole ring until no card pokes off screen anywhere on its path.
      for (let pass = 0; pass < 3; pass++) {
        let overflow = 1
        for (let k = 0; k < ARC_SAMPLES; k += 4) {
          const point = project((k / ARC_SAMPLES) * FULL_TURN)
          overflow = Math.max(
            overflow,
            (Math.abs(point.x - centreX) + (cardWidth * point.scale) / 2) / roomX,
            (Math.abs(point.y - centreY) + (cardHeight * point.scale) / 2) / roomY,
          )
        }
        if (overflow <= 1.001) break
        semiMajor /= overflow
        semiMinor /= overflow
      }

      measureArcLengths()
      svgRef.current?.setAttribute('viewBox', `0 0 ${width} ${height}`)
    }

    const measureArcLengths = () => {
      let previous = project(0)
      for (let k = 1; k <= ARC_SAMPLES; k++) {
        const point = project((k / ARC_SAMPLES) * FULL_TURN)
        // A step sideways is measured against the card's width, a step up or down against its height.
        const scale = (point.scale + previous.scale) / 2
        const step = Math.max(Math.abs(point.x - previous.x) / cardWidth, Math.abs(point.y - previous.y) / cardHeight)
        arcLengths[k] = arcLengths[k - 1] + step / scale
        previous = point
      }
    }

    /**
     * Ring angle at `turn` (a fraction of the way round, any real number), measured along the
     * ring's length. Turn 0 is angle 0: the right end of the ring.
     */
    const angleAt = (turn: number) => {
      const target = (turn - Math.floor(turn)) * arcLengths[ARC_SAMPLES]
      let low = 0
      let high = ARC_SAMPLES
      while (high - low > 1) {
        const middle = (low + high) >> 1
        if (arcLengths[middle] <= target) low = middle
        else high = middle
      }
      const segment = arcLengths[high] - arcLengths[low]
      const within = segment > 0 ? (target - arcLengths[low]) / segment : 0
      return ((low + within) / ARC_SAMPLES) * FULL_TURN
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

    // Cards stay fully visible all the way round: the auth card sits above the ring,
    // so they slide behind it and come back out the other side.
    const draw = () => {
      for (let i = 0; i < count; i++) {
        const point = project(angleAt(progress + i / count))
        points[i] = point

        const active = i === hoveredIndex.current || i === focusedIndex.current || i === selectedIndex.current
        const card = cardRefs.current[i]
        if (card) {
          card.style.transform = `translate3d(${(point.x - cardWidth / 2).toFixed(2)}px, ${(point.y - cardHeight / 2).toFixed(2)}px, 0) scale(${point.scale.toFixed(4)})`
          card.style.zIndex = String(Math.round((point.depth + 1) * 50) + 1)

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
        const mid = project(angleAt(progress + (i + 0.5) / count))
        // Quadratic control point chosen so the curve passes through the ring's midpoint.
        const controlX = 2 * mid.x - (from.x + to.x) / 2
        const controlY = 2 * mid.y - (from.y + to.y) / 2
        const nearness = (mid.depth + 1) / 2

        const line = lineRefs.current[i]
        if (line) {
          line.setAttribute('d', `M${from.x.toFixed(1)} ${from.y.toFixed(1)}Q${controlX.toFixed(1)} ${controlY.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`)
          line.setAttribute('stroke-opacity', (0.1 + nearness * 0.38).toFixed(3))
        }

        const pulse = pulseRefs.current[i]
        if (pulse) {
          // Pulses run from card i to card i + 1: the direction the ring turns.
          const t = (pulseClock / PULSE_SECONDS + i / count) % 1
          const u = 1 - t
          pulse.setAttribute('cx', (u * u * from.x + 2 * u * t * controlX + t * t * to.x).toFixed(1))
          pulse.setAttribute('cy', (u * u * from.y + 2 * u * t * controlY + t * t * to.y).toFixed(1))
          const glow = animating ? Math.sin(Math.PI * t) * (0.35 + nearness * 0.65) : 0
          pulse.setAttribute('opacity', glow.toFixed(3))
        }
      }
    }

    const tick = (time: number) => {
      const elapsed = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0
      lastTime = time

      if (focusedIndex.current !== null) {
        // Turn the keyboard-focused card to the right end of the ring (turn 0), clear of the form.
        const offset = wrapTurn(-(progress + focusedIndex.current / count))
        progress += offset * (1 - Math.exp(-elapsed * FOCUS_EASING))
      } else if (hoveredIndex.current === null) {
        progress += elapsed / SECONDS_PER_REVOLUTION
      }
      progress -= Math.floor(progress)
      pulseClock += elapsed
      draw()
      frame = requestAnimationFrame(tick)
    }

    const start = () => {
      cancelAnimationFrame(frame)
      animating = false
      if (!wideScreen.matches) return // the orbit is hidden below 768px
      measure()
      if (reducedMotion.matches) {
        draw() // still ring, no animation
        return
      }
      animating = true
      lastTime = 0
      frame = requestAnimationFrame(tick)
    }

    redraw.current = () => {
      if (animating) return
      if (focusedIndex.current !== null) progress = -focusedIndex.current / count
      draw()
    }

    const resizeObserver = new ResizeObserver(() => {
      measure()
      if (!animating) draw()
    })
    resizeObserver.observe(stage)
    reducedMotion.addEventListener('change', start)
    wideScreen.addEventListener('change', start)
    start()

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      reducedMotion.removeEventListener('change', start)
      wideScreen.removeEventListener('change', start)
    }
  }, [events])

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
