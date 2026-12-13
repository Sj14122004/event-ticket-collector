import { Logo } from '../../components/Logo'
import { ButtonLink } from '../../components/ButtonLink'
import { useSignedInUser } from '../../components/currentUser'

const sectionLinks = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#categories', label: 'Events' },
  { href: '#organisers', label: 'For organisers' },
  { href: '#faq', label: 'FAQ' },
]

export function SiteHeader() {
  const user = useSignedInUser()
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
        {/* Logged in: one way back to the dashboard. Still checking: nothing, so the buttons don't flicker. */}
        <div className="flex items-center gap-3 sm:gap-4">
          {user ? (
            <ButtonLink href="/dashboard">Go to dashboard</ButtonLink>
          ) : user === null ? (
            <>
              <a href="/login" className="text-sm font-bold text-ink hover:text-signal">Sign in</a>
              <ButtonLink href="/signup">Create account</ButtonLink>
            </>
          ) : null}
        </div>
      </nav>
    </header>
  )
}
