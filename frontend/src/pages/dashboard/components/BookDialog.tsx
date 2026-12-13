import { useState, type FormEvent } from 'react'
import { ApiError, bookTickets, paymentsEnabled, rupees, startCheckout, type Booking, type EncoreEvent } from '../../../services/api'
import { useLoad } from '../useLoad'
import { Dialog, Field, fieldClass } from './Dialog'
import { PillButton } from './Panel'

const MAX_TICKETS = 10
/** Shown as a preview only: the server decides the real price. */
const KNOWN_OFFERS: Record<string, number> = { FLASH20: 20 }

/** Choose tickets, add a promo code, see the price, then pay on Stripe (or book straight away when payments are off). */
export function BookDialog({ event, onClose, onBooked }: { event: EncoreEvent; onClose: () => void; onBooked: (booking: Booking) => void }) {
  const [tickets, setTickets] = useState(1)
  const [promoCode, setPromoCode] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const payments = useLoad(paymentsEnabled)

  const most = Math.min(MAX_TICKETS, event.seatsAvailable)
  const code = promoCode.trim().toUpperCase()
  const percentOff = KNOWN_OFFERS[code] ?? 0
  const subtotal = event.price * tickets
  const discount = Math.round(subtotal * percentOff) / 100
  const total = subtotal - discount
  const paying = payments.data === true && total > 0

  async function submit(form: FormEvent) {
    form.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      if (payments.data) {
        const result = await startCheckout(event.id, tickets, promoCode)
        if ('checkoutUrl' in result) {
          // Off to Stripe's secure page; it sends the buyer back to Tickets when paid.
          window.location.assign(result.checkoutUrl)
          return
        }
        onBooked(result.booking)
      } else {
        onBooked(await bookTickets(event.id, tickets, promoCode))
      }
      setBusy(false)
    } catch (error) {
      const failure = error as ApiError
      setErrors(Object.keys(failure.fields ?? {}).length ? failure.fields : { form: failure.message })
      setBusy(false)
    }
  }

  const label = paying ? `Pay ${rupees(total)}` : `Book ${tickets} ${tickets === 1 ? 'ticket' : 'tickets'}`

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

        <dl className="space-y-1.5 border-t border-line pt-4 text-sm text-mute">
          <div className="flex justify-between">
            <dt>
              {tickets} × {rupees(event.price)}
            </dt>
            <dd>{rupees(subtotal)}</dd>
          </div>
          {percentOff > 0 && (
            <div className="flex justify-between text-signal">
              <dt>
                {code}, {percentOff}% off
              </dt>
              <dd>−{rupees(discount)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between pt-1">
            <dt className="font-semibold text-ink">Total</dt>
            <dd className="text-lg font-bold text-ink">{rupees(total)}</dd>
          </div>
        </dl>

        {paying && <p className="text-xs text-mute">You’ll pay on Stripe’s secure page. Your seats are held for 30 minutes while you pay.</p>}
        {errors.form && <p role="alert" className="text-sm font-semibold text-signal">{errors.form}</p>}
        <PillButton tone="red" type="submit" disabled={busy || payments.loading} className="h-10 w-full">
          {busy ? (paying ? 'Opening secure payment…' : 'Booking…') : label}
        </PillButton>
      </form>
    </Dialog>
  )
}
