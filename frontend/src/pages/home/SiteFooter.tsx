import { Logo } from '../../components/Logo'

const currentYear = new Date().getFullYear()

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-stage py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 text-sm text-mute md:flex-row md:items-center md:justify-between">
        <Logo />
        <p>© {currentYear} Encore. Built for the Incubyte TDD kata.</p>
      </div>
    </footer>
  )
}
