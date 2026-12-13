import type { ReactNode } from 'react'

type Variant = 'primary' | 'ghost'

const styles: Record<Variant, string> = {
  primary: 'bg-signal text-white hover:bg-signal-deep',
  ghost: 'border border-line text-ink hover:border-mute',
}

/** A link styled as a button, used for every call to action on the site. */
export function ButtonLink({ to, variant = 'primary', children }: { to: string; variant?: Variant; children: ReactNode }) {
  return (
    <a
      href={to}
      className={`inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-bold transition-colors ${styles[variant]}`}
    >
      {children}
    </a>
  )
}
