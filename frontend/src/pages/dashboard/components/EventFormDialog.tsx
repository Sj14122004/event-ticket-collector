import { useState, type FormEvent } from 'react'
import { addEvent, EVENT_CATEGORIES, listVenues, updateEvent, type ApiError, type EncoreEvent, type EventCategory } from '../../../services/api'
import { useLoad } from '../useLoad'
import { Dialog, Field, fieldClass } from './Dialog'
import { PillButton } from './Panel'

/** A date as "2027-01-31T19:00" in local time, the format a date-time input uses. */
function localInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 7 pm a week from now, the starting value for a new event. */
function aWeekFromNow(): string {
  const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  date.setHours(19, 0, 0, 0)
  return localInputValue(date)
}

interface EventFormDialogProps {
  /** The event to edit; leave out to add a new one. */
  event?: EncoreEvent
  onClose: () => void
  onSaved: (event: EncoreEvent) => void
}

/** Admins only: add an event, or edit one's details. Seats are added separately, with Add seats. */
export function EventFormDialog({ event, onClose, onSaved }: EventFormDialogProps) {
  const editing = Boolean(event)
  const venues = useLoad(() => listVenues())
  const [form, setForm] = useState({
    code: event?.code ?? '',
    name: event?.name ?? '',
    category: event?.category ?? ('concert' as EventCategory),
    venueId: event?.venue.id ?? '',
    startsAt: event ? localInputValue(event.startsAt) : aWeekFromNow(),
    price: String(event?.price ?? 499),
    seats: '100',
    description: event?.description ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const set = (field: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [field]: e.target.value })

  async function submit(submitted: FormEvent) {
    submitted.preventDefault()
    setBusy(true)
    setErrors({})
    const startsAt = new Date(form.startsAt)
    const details = {
      code: form.code.trim() || undefined,
      name: form.name,
      description: form.description,
      category: form.category,
      venueId: form.venueId,
      startsAt: Number.isNaN(startsAt.getTime()) ? form.startsAt : startsAt.toISOString(),
      price: Number(form.price),
    }
    try {
      onSaved(event ? await updateEvent(event.id, details) : await addEvent({ ...details, description: details.description || undefined, seats: Number(form.seats) }))
    } catch (error) {
      const failure = error as ApiError
      setErrors(Object.keys(failure.fields ?? {}).length ? failure.fields : { form: failure.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title={editing ? `Edit ${event?.name}` : 'Add an event'} onClose={onClose} wide>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Field label="Name" error={errors.name}>
          <input value={form.name} onChange={set('name')} maxLength={120} required className={fieldClass} />
        </Field>
        <Field label={editing ? 'Event code' : 'Event code (optional)'} error={errors.code}>
          <input value={form.code} onChange={set('code')} maxLength={40} placeholder="e.g. NEON-LIVE" className={`${fieldClass} uppercase`} />
        </Field>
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
          {!editing && (
            <Field label="Seats" error={errors.seats}>
              <input type="number" min={1} step="1" value={form.seats} onChange={set('seats')} required className={fieldClass} />
            </Field>
          )}
        </div>
        <div className="sm:col-span-2">
          <Field label="Description (optional)" error={errors.description}>
            <textarea value={form.description} onChange={set('description')} maxLength={2000} rows={3} className={`${fieldClass} h-auto py-2`} />
          </Field>
        </div>
        {errors.form && <p role="alert" className="text-sm font-semibold text-signal sm:col-span-2">{errors.form}</p>}
        <PillButton tone="red" type="submit" disabled={busy} className="h-10 sm:col-span-2">
          {busy ? (editing ? 'Saving…' : 'Adding…') : editing ? 'Save changes' : 'Add event'}
        </PillButton>
      </form>
    </Dialog>
  )
}
