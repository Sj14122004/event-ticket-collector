import { useEffect, useRef } from 'react'
import type { Pass } from '../../../data/dashboardData'
import { CloseIcon } from './Icons'
import { PassQrCode } from './TicketCodes'

const timeFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** The pass at full size, for scanning at the gate, with the entry details. */
export function PassDialog({ pass, onClose }: { pass: Pass; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="pass-title"
      onClose={onClose}
      className="m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-2xl border border-rim bg-panel p-6 text-zinc-100 backdrop:bg-black/70"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="pass-title" className="font-display text-2xl tracking-wide">{pass.title}</h2>
          <p className="text-sm text-zinc-400">{timeFormat.format(pass.startsAt)}</p>
        </div>
        <button type="button" onClick={() => dialogRef.current?.close()} className="rounded-lg p-1.5 text-zinc-400 hover:bg-panel-raised hover:text-white" aria-label="Close">
          <CloseIcon />
        </button>
      </div>
      <div className="mt-5 grid place-items-center rounded-xl bg-white p-4">
        <PassQrCode code={pass.id} className="h-52 w-52" />
      </div>
      <p className="mt-2 text-center text-xs text-zinc-500">Pass {pass.id}. Turn your screen brightness up at the gate.</p>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div><dt className="text-zinc-500">Venue</dt><dd className="font-semibold">{pass.venue}</dd></div>
        <div><dt className="text-zinc-500">Doors open</dt><dd className="font-semibold">{pass.doorsOpen}</dd></div>
        <div><dt className="text-zinc-500">Entry</dt><dd className="font-semibold">{pass.gate}</dd></div>
        <div><dt className="text-zinc-500">Seat</dt><dd className="font-semibold">{pass.seat}</dd></div>
      </dl>
    </dialog>
  )
}
