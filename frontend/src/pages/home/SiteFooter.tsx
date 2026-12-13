import { Logo } from '../../components/Logo'

const currentYear = new Date().getFullYear()

const exploreLinks = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#categories', label: 'Events' },
  { href: '#organisers', label: 'For organisers' },
  { href: '#faq', label: 'FAQ' },
]

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-stage pt-16 pb-10 text-sm">
      <div className="mx-auto grid max-w-6xl gap-12 px-6 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs leading-relaxed text-mute">
            Concerts, conferences, sports and theatre, booked in a few taps.
          </p>
        </div>

        <nav aria-label="Footer">
          <h2 className="font-bold text-ink">Explore</h2>
          <ul className="mt-4 space-y-3 text-mute">
            {exploreLinks.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="hover:text-ink">{link.label}</a>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="font-bold text-ink">Get in touch</h2>
          <p className="mt-4 leading-relaxed text-mute">Questions about a booking or listing an event?</p>
          <a href="mailto:joshishivam2004@gmail.com" className="mt-2 inline-block font-bold text-ink hover:text-signal">
            joshishivam2004@gmail.com
          </a>
        </div>
      </div>

      <div className="mx-auto mt-14 max-w-6xl px-6">
        <p className="border-t border-line pt-6 text-mute">© {currentYear} Encore. Built for the Incubyte TDD kata.</p>
      </div>
    </footer>
  )
}
