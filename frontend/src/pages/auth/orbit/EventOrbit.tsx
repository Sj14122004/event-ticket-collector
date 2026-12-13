import { useEffect, useLayoutEffect, useRef } from 'react'
import type { ShowcaseEvent } from '../../../data/showcaseEvents'

/** Card width range in px; the actual width scales with the ring so cards never crowd. */
const MIN_CARD_WIDTH = 120
const MAX_CARD_WIDTH = 180
/** Seconds for one full revolution: slow enough to feel architectural, not busy. */
const SECONDS_PER_REVOLUTION = 80
/** Limits for the ring's vertical squash (sine of its tilt towards the viewer). */
const MIN_RING_TILT = 0.35
const MAX_RING_TILT = 0.8
/** Seconds for a light pulse to travel from one card to the next. */
const PULSE_SECONDS = 3.6
/** How far back the camera sits, as a multiple of the ring radius. Bigger = flatter perspective. */
const CAMERA_DISTANCE = 5

interface EventOrbitProps {
  events: ShowcaseEvent[]
  selectedId: string | null
  onHover: (id: string | null) => void
  onSelect: (id: string) => void
}

/**
 * A slowly revolving, tilted ring of event cards, each joined to the next by a fine line.
 *
 * Positions are computed in a requestAnimationFrame loop and written straight to the DOM
 * (transforms and SVG attributes), so React never re-renders per frame.
 * The loop only runs on screens 768px and wider, and not at all with reduced motion.
 */
export function EventOrbit({ events, selectedId, onHover, onSelect }: EventOrbitProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const cardRefs = useRef<(HTMLDivElement | null)[]>([])
  const dimRefs = useRef<(HTMLSpanElement | null)[]>([])
  const lineRefs = useRef<(SVGLineElement | null)[]>([])
  const pulseRefs = useRef<(SVGCircleElement | null)[]>([])
  const hoveredIndex = useRef<number | null>(null)
  const selectedIndex = useRef(-1)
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
    const centres = events.map(() => ({ x: 0, y: 0, depth: 0 }))

    let angle = Math.PI / 2 // first card starts front and centre
    let pulseClock = 0
    let width = 0
    let height = 0
    let radius = 0
    let ringTilt = MAX_RING_TILT
    let cardWidth = MAX_CARD_WIDTH
    let cardHeight = 0
    let frame = 0
    let lastTime = 0
    let showPulses = true

    const measure = () => {
      const rect = stage.getBoundingClientRect()
      width = rect.width
      height = rect.height
      // The ring is wide enough to pass around the centred auth card,
      // and tilted so it reaches towards the top and bottom of the screen.
      radius = Math.min(width * 0.42, 660)
      cardWidth = Math.max(MIN_CARD_WIDTH, Math.min(MAX_CARD_WIDTH, radius * 0.3))
      for (const card of cardRefs.current) {
        if (card) card.style.width = `${cardWidth}px`
      }
      cardHeight = cardRefs.current[0]?.offsetHeight ?? 0
      // Tilt so the nearest (largest) card still fits on screen with a small margin.
      const frontScale = CAMERA_DISTANCE / (CAMERA_DISTANCE - 1)
      const room = height / 2 - (cardHeight / 2) * frontScale - 16
      ringTilt = Math.max(MIN_RING_TILT, Math.min(MAX_RING_TILT, room / (radius * frontScale)))
      svgRef.current?.setAttribute('viewBox', `0 0 ${width} ${height}`)
    }

    const draw = () => {
      const focal = radius * CAMERA_DISTANCE
      const cx = width / 2
      const cy = height / 2

      for (let i = 0; i < count; i++) {
        const theta = angle + i * spacing
        const x = radius * Math.cos(theta)
        const z = radius * Math.sin(theta) // positive = towards the viewer
        const scale = focal / (focal - z)
        const depth = (z + radius) / (2 * radius) // 0 = back of the ring, 1 = front
        const sx = cx + x * scale
        const sy = cy + z * ringTilt * scale
        centres[i] = { x: sx, y: sy, depth }

        const card = cardRefs.current[i]
        if (card) {
          card.style.transform = `translate3d(${(sx - cardWidth / 2).toFixed(2)}px, ${(sy - cardHeight / 2).toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
          card.style.zIndex = String(Math.round(depth * 100) + 1)
        }
        const dim = dimRefs.current[i]
        if (dim) {
          const active = i === hoveredIndex.current || i === selectedIndex.current
          dim.style.opacity = active ? '0' : ((1 - depth) * 0.62).toFixed(3)
        }
      }

      for (let i = 0; i < count; i++) {
        const from = centres[i]
        const to = centres[(i + 1) % count]
        const depth = (from.depth + to.depth) / 2

        const line = lineRefs.current[i]
        if (line) {
          line.setAttribute('x1', from.x.toFixed(1))
          line.setAttribute('y1', from.y.toFixed(1))
          line.setAttribute('x2', to.x.toFixed(1))
          line.setAttribute('y2', to.y.toFixed(1))
          line.setAttribute('stroke-opacity', (0.16 + depth * 0.44).toFixed(3))
        }

        const pulse = pulseRefs.current[i]
        if (pulse) {
          // Pulses travel from card i to card i + 1, the same way the ring turns.
          const t = (pulseClock / PULSE_SECONDS + i / count) % 1
          pulse.setAttribute('cx', (from.x + (to.x - from.x) * t).toFixed(1))
          pulse.setAttribute('cy', (from.y + (to.y - from.y) * t).toFixed(1))
          const visibility = showPulses ? Math.sin(Math.PI * t) * (0.35 + depth * 0.65) : 0
          pulse.setAttribute('opacity', visibility.toFixed(3))
        }
      }
    }

    const tick = (time: number) => {
      const elapsed = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0
      lastTime = time
      if (hoveredIndex.current === null) angle += (elapsed * 2 * Math.PI) / SECONDS_PER_REVOLUTION
      pulseClock += elapsed
      draw()
      frame = requestAnimationFrame(tick)
    }

    const start = () => {
      cancelAnimationFrame(frame)
      if (!wideScreen.matches) return // the orbit is hidden below 768px
      measure()
      showPulses = !reducedMotion.matches
      draw()
      if (reducedMotion.matches) return // still ring, no animation
      lastTime = 0
      frame = requestAnimationFrame(tick)
    }

    redraw.current = () => {
      if (reducedMotion.matches) draw()
    }

    const resizeObserver = new ResizeObserver(() => {
      measure()
      draw()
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

  return (
    <div ref={stageRef} className="absolute inset-0">
      <svg ref={svgRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        {events.map((event, i) => (
          <line key={event.id} ref={(el) => { lineRefs.current[i] = el }} stroke="#ffffff" strokeWidth="1" />
        ))}
        {events.map((event, i) => (
          <circle key={event.id} ref={(el) => { pulseRefs.current[i] = el }} r="2.4" fill="#ff6b7d" opacity="0" />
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
              onFocus={() => handleEnter(i)}
              onBlur={handleLeave}
              onClick={() => onSelect(event.id)}
              className={`relative block w-full overflow-hidden rounded-[10px] border bg-[#24242a] text-left shadow-[0_22px_45px_-16px_rgba(0,0,0,0.9)] transition-[transform,border-color,filter] duration-300 ease-out hover:-translate-y-2 hover:brightness-110 focus-visible:-translate-y-2 focus-visible:brightness-110 ${
                selected ? '-translate-y-2 border-accent' : 'border-white/15 hover:border-white/35'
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
