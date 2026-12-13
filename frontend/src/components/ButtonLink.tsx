import type { ReactNode } from 'react'

type Variant = 'primary' | 'ghost'

const styles: Record<Variant, string> = {
  primary: 'bg-signal text-white hover:bg-signal-deep',
  ghost: 'border border-line text-ink hover:border-mute',
}

/** A link styled as a button, used for every call to action on the site. */
export function ButtonLink({ href, variant = 'primary', children }: { href: string; variant?: Variant; children: ReactNode }) {
  return (
    <a
      href={href}
      className={`inline-flex items-center justify-center rounded-full px-4 py-2.5 text-sm sm:px-6 sm:py-3 font-bold transition-colors ${styles[variant]}`}
    >
      {children}
    </a>
  )
}
