import type { Pass } from '../../../data/dashboardData'
import { formatTimeLeft, useCountdown } from '../useCountdown'
import { PinIcon, QrIcon, ShareIcon } from './Icons'
import { PillButton } from './Panel'

interface HeroProps {
  firstName: string
  pass: Pass
  onOpenPass: () => void
  onNotify: (message: string) => void
}

/** Tonight's event, front and centre: the pass, directions and sharing with friends. */
export function Hero({ firstName, pass, onOpenPass, onNotify }: HeroProps) {
  const left = useCountdown(pass.startsAt, 30_000)
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pass.venue)}`

  async function share() {
    const text = `I'm going to ${pass.title} at ${pass.venue}. Book with me on Encore!`
    try {
      if (navigator.share) {
        await navigator.share({ title: pass.title, text, url: window.location.origin })
        return
      }
      await navigator.clipboard.writeText(`${text} ${window.location.origin}`)
      onNotify('Invite copied. Paste it to your friends.')
    } catch {
      // Closing the share sheet is not an error.
    }
  }

  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden rounded-2xl border border-rim bg-panel">
      <img src={pass.image} alt="" className="absolute inset-y-0 right-0 h-full w-full object-cover opacity-90 sm:w-3/5" />
      <div className="absolute inset-0 bg-gradient-to-r from-panel via-panel/95 to-panel/10" aria-hidden="true" />
      <div className="relative max-w-xl p-6 sm:p-8">
        <h2 id="hero-title" className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Ready for tonight, {firstName}?</h2>
        <p className="mt-2 text-zinc-300">
          Your VIP pass for <strong className="font-semibold text-white">{pass.title}</strong> is ready. Doors open {pass.doorsOpen}, show starts in{' '}
          {formatTimeLeft(left)}.
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <PillButton tone="gold" onClick={onOpenPass} className="h-10">
            <QrIcon className="h-4 w-4" />
            View ticket QR
          </PillButton>
          <a
            href={mapsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-rim bg-panel-raised/80 px-3.5 text-sm font-semibold text-zinc-100 hover:border-zinc-500"
          >
            <PinIcon className="h-4 w-4" />
            Directions
          </a>
          <PillButton onClick={share} className="h-10 bg-panel-raised/80">
            <ShareIcon className="h-4 w-4" />
            Share with your squad
          </PillButton>
        </div>
      </div>
    </section>
  )
}
