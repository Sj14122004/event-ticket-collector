import type { ButtonHTMLAttributes, ReactNode } from 'react'

/** A right-rail block: a titled panel on the stage background. */
export function Panel({ title, icon, children, id }: { title: string; icon: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} aria-labelledby={`${title}-heading`} className="rounded-2xl border border-line bg-surface p-5">
      <h2 id={`${title}-heading`} className="flex items-center gap-2 text-[15px] font-bold text-ink">
        <span className="text-mute">{icon}</span>
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Small pill button used inside cards. */
export function PillButton({ tone = 'quiet', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'red' | 'quiet' }) {
  const tones = {
    red: 'bg-signal text-white hover:bg-signal-deep',
    quiet: 'border border-line bg-line/60 text-ink hover:border-zinc-500 hover:text-white',
  }
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${tones[tone]} ${className}`}
    />
  )
}
