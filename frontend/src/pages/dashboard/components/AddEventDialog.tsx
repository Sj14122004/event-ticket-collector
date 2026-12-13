import { useState, type FormEvent } from 'react'
import { addEvent, EVENT_CATEGORIES, listVenues, type ApiError, type EncoreEvent, type EventCategory } from '../../../services/api'
import { useLoad } from '../useLoad'
import { Dialog, Field, fieldClass } from './Dialog'
import { PillButton } from './Panel'

/** "2027-01-31T19:00" a week from now, for the date-time input's starting value. */
function aWeekFromNow(): string {
  const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  date.setHours(19, 0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T19:00`
}

/** Anyone signed in can add an event; it's theirs to delete later. */
export function AddEventDialog({ onClose, onAdded }: { onClose: () => void; onAdded: (event: EncoreEvent) => void }) {
  const venues = useLoad(() => listVenues())
  const [form, setForm] = useState({ name: '', category: 'concert' as EventCategory, venueId: '', startsAt: aWeekFromNow(), price: '499', seats: '100', description: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const set = (field: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [field]: e.target.value })

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      const startsAt = new Date(form.startsAt)
      onAdded(
        await addEvent({
          name: form.name,
          description: form.description || undefined,
          category: form.category,
          venueId: form.venueId,
          startsAt: Number.isNaN(startsAt.getTime()) ? form.startsAt : startsAt.toISOString(),
          price: Number(form.price),
          seats: Number(form.seats),
        }),
      )
    } catch (error) {
      const failure = error as ApiError
      setErrors(Object.keys(failure.fields ?? {}).length ? failure.fields : { form: failure.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title="Add an event" onClose={onClose} wide>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <div className="sm:col-span-2">
          <Field label="Name" error={errors.name}>
            <input value={form.name} onChange={set('name')} maxLength={120} required className={fieldClass} />
          </Field>
        </div>
        <Field label="Category" error={errors.category}>
          <select value={form.category} onChange={set('category')} className={`${fieldClass} capitalize`}>
            {EVENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Venue" error={errors.venueId ?? venues.error}>
          <select value={form.venueId} onChange={set('venueId')} required className={fieldClass}>
            <option value="">{venues.loading ? 'Loading venues…' : 'Choose a venue'}</option>
            {venues.data?.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.name}, {venue.city}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Starts" error={errors.startsAt}>
          <input type="datetime-local" value={form.startsAt} onChange={set('startsAt')} required className={fieldClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Price (₹)" error={errors.price}>
            <input type="number" min={0} step="1" value={form.price} onChange={set('price')} required className={fieldClass} />
          </Field>
          <Field label="Seats" error={errors.seats}>
            <input type="number" min={1} step="1" value={form.seats} onChange={set('seats')} required className={fieldClass} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Description (optional)" error={errors.description}>
            <textarea value={form.description} onChange={set('description')} maxLength={2000} rows={3} className={`${fieldClass} h-auto py-2`} />
          </Field>
        </div>
        {errors.form && <p role="alert" className="text-sm font-semibold text-signal sm:col-span-2">{errors.form}</p>}
        <PillButton tone="red" type="submit" disabled={busy} className="h-10 sm:col-span-2">
          {busy ? 'Adding…' : 'Add event'}
        </PillButton>
      </form>
    </Dialog>
  )
}
