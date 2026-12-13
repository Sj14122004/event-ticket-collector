import { useState, type FormEvent } from 'react'
import { addSeats, type ApiError, type EncoreEvent } from '../../../services/api'
import { Dialog, Field, fieldClass } from './Dialog'
import { PillButton } from './Panel'

/** Admins only: add seats to an event, raising both its total and what is still available. */
export function AddSeatsDialog({ event, onClose, onSaved }: { event: EncoreEvent; onClose: () => void; onSaved: (event: EncoreEvent) => void }) {
  const [seats, setSeats] = useState('50')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(submitted: FormEvent) {
    submitted.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSaved(await addSeats(event.id, Number(seats)))
    } catch (failure) {
      const { fields, message } = failure as ApiError
      setError(fields?.seats ?? message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title={`Add seats to ${event.name}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <p className="text-sm text-mute">
          {event.seatsAvailable} of {event.seatsTotal} seats are still available.
        </p>
        <Field label="Seats to add" error={error}>
          <input type="number" min={1} step="1" value={seats} onChange={(e) => setSeats(e.target.value)} required className={fieldClass} />
        </Field>
        <PillButton tone="red" type="submit" disabled={busy} className="h-10">
          {busy ? 'Adding…' : 'Add seats'}
        </PillButton>
      </form>
    </Dialog>
  )
}
