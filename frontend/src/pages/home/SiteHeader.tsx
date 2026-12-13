import { Logo } from '../../components/Logo'
import { ButtonLink } from '../../components/ButtonLink'

const sectionLinks = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#categories', label: 'Events' },
  { href: '#organisers', label: 'For organisers' },
]

export function SiteHeader() {
  return (
    <header className="absolute inset-x-0 top-0 z-20">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5" aria-label="Main">
        <Logo />
        <ul className="hidden gap-8 text-sm text-mute md:flex">
          {sectionLinks.map((link) => (
            <li key={link.href}>
              <a href={link.href} className="hover:text-ink">{link.label}</a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-4">
          <a href="/login" className="text-sm font-bold text-ink hover:text-signal">Sign in</a>
          <span className="hidden sm:inline-flex"><ButtonLink href="/register">Create account</ButtonLink></span>
        </div>
      </nav>
    </header>
  )
}
