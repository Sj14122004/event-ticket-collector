import { useState, type FormEvent } from 'react'
import {
  askToSplit,
  closeSplit,
  joinSplit,
  leaveSplit,
  listMySplits,
  listOpenSplits,
  rupees,
  searchEvents,
  type ApiError,
  type BillSplit,
} from '../../../services/api'
import { Dialog, Field, fieldClass } from '../components/Dialog'
import { PlusIcon, UsersIcon } from '../components/Icons'
import { PillButton } from '../components/Panel'
import { useDashboard } from '../dashboardContext'
import { useLoad } from '../useLoad'

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

function Members({ split }: { split: BillSplit }) {
  return (
    <span className="flex items-center -space-x-2" aria-label={`In this split: ${split.members.map((m) => m.firstName).join(', ')}`}>
      {split.members.map((member, index) => (
        <span
          key={`${member.firstName}-${index}`}
          title={member.firstName}
          className={`grid h-8 w-8 place-items-center rounded-full border-2 border-surface text-xs font-bold ${index === 0 ? 'bg-signal text-white' : 'bg-ink text-stage'}`}
        >
          {member.firstName[0]}
        </span>
      ))}
      {Array.from({ length: split.seatsLeft }, (_, index) => (
        <span key={`open-${index}`} className="grid h-8 w-8 place-items-center rounded-full border-2 border-dashed border-line bg-surface text-xs text-zinc-500" aria-hidden="true">
          ?
        </span>
      ))}
    </span>
  )
}

/** Squad booking: events where people want to split the bill, who's in each split, and asking for one. */
export function SquadSection() {
  const { notify } = useDashboard()
  const open = useLoad(listOpenSplits)
  const mine = useLoad(listMySplits)
  const [asking, setAsking] = useState(false)

  const refresh = () => {
    open.reload()
    mine.reload()
  }

  async function act(action: () => Promise<unknown>, message: string) {
    try {
      await action()
      refresh()
      notify(message)
    } catch (error) {
      notify((error as Error).message)
    }
  }

  const mySplits = mine.data ?? []
  const events = open.data ?? []

  return (
    <section aria-labelledby="squad-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="squad-heading" className="text-xl font-bold text-white">Split the bill</h2>
          <p className="mt-1 text-sm text-mute">Team up with people going to the same event and each pay your share.</p>
        </div>
        <PillButton tone="red" onClick={() => setAsking(true)}>
          <PlusIcon className="h-4 w-4" />
          Ask to split the bill
        </PillButton>
      </div>

      {mySplits.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-zinc-300">Your splits</h3>
          <ul className="mt-2 space-y-3">
            {mySplits.map((split) => (
              <li key={split.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-signal/40 bg-signal/5 p-4">
                <span className="min-w-0">
                  <span className="block font-semibold text-white">{split.event.name}</span>
                  <span className="block text-sm text-mute">
                    {dateFormat.format(split.event.startsAt)}, {split.event.venue.name}. {split.isMine ? 'You started it.' : `${split.host.firstName} started it.`}
                  </span>
                  {split.note && <span className="block text-sm text-mute">“{split.note}”</span>}
                  <span className="mt-2 block text-sm text-ink">
                    {split.full ? 'Everyone’s in. ' : `${split.seatsLeft} ${split.seatsLeft === 1 ? 'seat' : 'seats'} to fill. `}
                    {rupees(split.shareEach)} each, {rupees(split.totalPrice)} in all.
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <Members split={split} />
                  {split.isMine ? (
                    <PillButton onClick={() => act(() => closeSplit(split.id), 'Split closed.')}>Close</PillButton>
                  ) : (
                    <PillButton onClick={() => act(() => leaveSplit(split.id), `You left the split for ${split.event.name}.`)}>Leave</PillButton>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <h3 className="mt-8 text-sm font-semibold text-zinc-300">Events with open splits</h3>
      {open.error ? (
        <p role="alert" className="mt-2 text-signal">{open.error}</p>
      ) : open.loading && !open.data ? (
        <p className="mt-2 text-mute">Loading splits…</p>
      ) : events.length === 0 ? (
        <p className="mt-2 rounded-2xl border border-line bg-surface p-6 text-mute">
          No one is looking to split right now. Be the first:{' '}
          <button type="button" onClick={() => setAsking(true)} className="font-semibold text-signal underline-offset-4 hover:underline">
            ask to split the bill
          </button>
          .
        </p>
      ) : (
        <ul className="mt-2 space-y-4">
          {events.map(({ event, splits }) => (
            <li key={event.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
              <div className="flex items-center gap-4 border-b border-line p-4">
                <img src={event.imageUrl} alt="" className="h-14 w-20 shrink-0 rounded-lg object-cover" />
                <span className="min-w-0">
                  <span className="block truncate font-bold text-white">{event.name}</span>
                  <span className="block text-sm text-mute">
                    {dateFormat.format(event.startsAt)}, {event.venue.name}, {event.venue.city}. {rupees(event.price)} a ticket
                  </span>
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-1.5 text-sm text-mute">
                  <UsersIcon className="h-4 w-4" />
                  {splits.length} {splits.length === 1 ? 'split' : 'splits'}
                </span>
              </div>
              <ul className="divide-y divide-line">
                {splits.map((split) => (
                  <li key={split.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <span className="min-w-0 text-sm">
                      <span className="block text-ink">
                        <strong>{split.host.firstName}</strong> wants {split.seats} people. {split.members.length} in, {split.seatsLeft} to go.
                      </span>
                      {split.note && <span className="block text-mute">“{split.note}”</span>}
                    </span>
                    <span className="flex items-center gap-3">
                      <Members split={split} />
                      <PillButton
                        tone={split.joined ? 'quiet' : 'red'}
                        disabled={split.joined}
                        onClick={() => act(() => joinSplit(split.id), `You joined ${split.host.firstName}’s split. ${rupees(split.shareEach)} is your share.`)}
                      >
                        {split.isMine ? 'Yours' : split.joined ? 'Joined' : `Join, ${rupees(split.shareEach)}`}
                      </PillButton>
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {asking && (
        <AskToSplitDialog
          onClose={() => setAsking(false)}
          onCreated={(split) => {
            setAsking(false)
            refresh()
            notify(`Your split for ${split.event.name} is up. We’ll tell you when people join.`)
          }}
        />
      )}
    </section>
  )
}

function AskToSplitDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (split: BillSplit) => void }) {
  const events = useLoad(() => searchEvents())
  const [eventId, setEventId] = useState('')
  const [seats, setSeats] = useState(2)
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const chosen = events.data?.find((event) => event.id === eventId)

  async function submit(form: FormEvent) {
    form.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      onCreated(await askToSplit(eventId, seats, note))
    } catch (error) {
      const failure = error as ApiError
      setErrors(Object.keys(failure.fields ?? {}).length ? failure.fields : { form: failure.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title="Ask to split the bill" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Event" error={errors.eventId ?? events.error}>
          <select value={eventId} onChange={(e) => setEventId(e.target.value)} className={fieldClass}>
            <option value="">{events.loading ? 'Loading events…' : 'Choose an event'}</option>
            {events.data?.map((event) => (
              <option key={event.id} value={event.id}>
                {event.name}, {event.venue.city}
              </option>
            ))}
          </select>
        </Field>
        <Field label="People, you included" error={errors.seats}>
          <select value={seats} onChange={(e) => setSeats(Number(e.target.value))} className={fieldClass}>
            {Array.from({ length: 9 }, (_, i) => i + 2).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Note (optional)" error={errors.note}>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Front row, anyone?" className={fieldClass} />
        </Field>
        {chosen && (
          <p className="text-sm text-mute">
            {seats} tickets come to {rupees(chosen.price * seats)}, so each person pays <strong className="text-ink">{rupees(chosen.price)}</strong>.
          </p>
        )}
        {errors.form && <p role="alert" className="text-sm font-semibold text-signal">{errors.form}</p>}
        <PillButton tone="red" type="submit" disabled={busy || !eventId} className="h-10 w-full">
          {busy ? 'Posting…' : 'Post my split'}
        </PillButton>
      </form>
    </Dialog>
  )
}
