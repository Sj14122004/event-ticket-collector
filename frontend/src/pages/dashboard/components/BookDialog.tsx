import { useState, type FormEvent } from 'react'
import { ApiError, bookTickets, rupees, type Booking, type EncoreEvent } from '../../../services/api'
import { Dialog, Field, fieldClass } from './Dialog'
import { PillButton } from './Panel'

const MAX_TICKETS = 10
/** Shown as a preview only: the server decides the real price. */
const KNOWN_OFFERS: Record<string, number> = { FLASH20: 20 }

/** Choose tickets, add a promo code, and book. */
export function BookDialog({ event, onClose, onBooked }: { event: EncoreEvent; onClose: () => void; onBooked: (booking: Booking) => void }) {
  const [tickets, setTickets] = useState(1)
  const [promoCode, setPromoCode] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const most = Math.min(MAX_TICKETS, event.seatsAvailable)
  const gross = event.price * tickets
  const percentOff = KNOWN_OFFERS[promoCode.trim().toUpperCase()] ?? 0
  const total = Math.round(gross * (100 - percentOff)) / 100

  async function submit(form: FormEvent) {
    form.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      onBooked(await bookTickets(event.id, tickets, promoCode))
    } catch (error) {
      const failure = error as ApiError
      setErrors(Object.keys(failure.fields ?? {}).length ? failure.fields : { form: failure.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title={`Book ${event.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Tickets" error={errors.tickets}>
          <select value={tickets} onChange={(e) => setTickets(Number(e.target.value))} className={fieldClass}>
            {Array.from({ length: most }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Promo code (optional)" error={errors.promoCode}>
          <input value={promoCode} onChange={(e) => setPromoCode(e.target.value)} maxLength={30} placeholder="FLASH20" className={`${fieldClass} uppercase`} />
        </Field>
        <p className="flex items-baseline justify-between border-t border-line pt-4 text-sm text-mute">
          <span>
            {tickets} × {rupees(event.price)}
            {percentOff > 0 && <span className="ml-1 font-semibold text-signal">, {percentOff}% off</span>}
          </span>
          <strong className="text-lg text-white">{rupees(total)}</strong>
        </p>
        {errors.form && <p role="alert" className="text-sm font-semibold text-signal">{errors.form}</p>}
        <PillButton tone="red" type="submit" disabled={busy} className="h-10 w-full">
          {busy ? 'Booking…' : `Book ${tickets} ${tickets === 1 ? 'ticket' : 'tickets'}`}
        </PillButton>
      </form>
    </Dialog>
  )
}
