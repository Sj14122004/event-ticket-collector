import { useEffect, useRef, useState, type ReactNode } from 'react'

/** A button that opens a panel below it; closes on Escape or a click outside. */
export function Dropdown({ button, label, children, align = 'right', width = 'w-80' }: { button: ReactNode; label: string; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; width?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent) => ref.current && !ref.current.contains(event.target as Node) && setOpen(false)
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-expanded={open} aria-haspopup="true" aria-label={label} onClick={() => setOpen(!open)} className="contents">
        {button}
      </button>
      {open && (
        <div className={`absolute top-full z-40 mt-2 ${width} max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-2 shadow-2xl ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}
