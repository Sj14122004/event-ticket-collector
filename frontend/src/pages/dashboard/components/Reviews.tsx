import { useId, useState, type FormEvent } from 'react'
import { listReviews, writeReview, type ApiError, type Review, type ReviewKind } from '../../../services/api'
import { useLoad } from '../useLoad'
import { fieldClass } from './Dialog'
import { StarIcon } from './Icons'
import { PillButton } from './Panel'

const MAX_COMMENT = 1000
const reviewDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** A row of five stars showing a rating (halves round to the nearest star). Read out as "4.3 out of 5 stars". */
export function Stars({ rating, className = 'h-4 w-4' }: { rating: number; className?: string }) {
  const filled = Math.round(rating)
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`} className="inline-flex text-signal">
      {[1, 2, 3, 4, 5].map((star) => (
        <StarIcon key={star} className={`${className} ${star <= filled ? 'fill-current' : 'text-zinc-600'}`} />
      ))}
    </span>
  )
}

/** Five radio buttons drawn as stars: click, or use the arrow keys. */
function StarPicker({ value, onChange }: { value: number; onChange: (rating: number) => void }) {
  const name = useId()
  const [hover, setHover] = useState(0)
  const shown = hover || value
  return (
    <fieldset className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
      <legend className="sr-only">Your rating</legend>
      {[1, 2, 3, 4, 5].map((star) => (
        <label key={star} className="cursor-pointer rounded p-0.5 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-signal" onMouseEnter={() => setHover(star)}>
          <input type="radio" name={name} value={star} checked={value === star} onChange={() => onChange(star)} className="sr-only" />
          <span className="sr-only">{star === 1 ? '1 star' : `${star} stars`}</span>
          <StarIcon className={`h-7 w-7 transition-colors ${star <= shown ? 'fill-current text-signal' : 'text-zinc-600'}`} />
        </label>
      ))}
    </fieldset>
  )
}

/** Your review: starts from the one you wrote, if any. Saving again replaces it. */
function ReviewForm({ kind, id, mine, onSaved }: { kind: ReviewKind; id: string; mine?: Review; onSaved: () => void }) {
  const [rating, setRating] = useState(mine?.rating ?? 0)
  const [comment, setComment] = useState(mine?.comment ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  async function submit(form: FormEvent) {
    form.preventDefault()
    if (!rating) {
      setError('Pick 1 to 5 stars.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await writeReview(kind, id, { rating, comment })
      setSaved(true)
      onSaved()
    } catch (failure) {
      const { fields, message } = failure as ApiError
      setError(Object.values(fields ?? {})[0] ?? message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-xl border border-line bg-stage p-4">
      <p className="text-sm font-semibold text-white">{mine ? 'Your review' : 'Rate it'}</p>
      <div className="mt-2">
        <StarPicker
          value={rating}
          onChange={(stars) => {
            setRating(stars)
            setSaved(false)
          }}
        />
      </div>
      <label className="mt-3 block">
        <span className="sr-only">Comment (optional)</span>
        <textarea
          value={comment}
          onChange={(e) => {
            setComment(e.target.value)
            setSaved(false)
          }}
          maxLength={MAX_COMMENT}
          rows={3}
          placeholder="What was it like? (optional)"
          className={`${fieldClass} h-auto resize-y py-2`}
        />
      </label>
      <div className="mt-3 flex items-center justify-between gap-3">
        <p role="status" className={`text-xs ${error ? 'font-semibold text-signal' : 'text-mute'}`}>
          {error || (saved ? 'Review saved.' : `${comment.length}/${MAX_COMMENT}`)}
        </p>
        <PillButton tone="red" type="submit" disabled={busy}>
          {busy ? 'Saving…' : mine ? 'Update review' : 'Post review'}
        </PillButton>
      </div>
    </form>
  )
}

/** Average rating, your review form, and everyone's reviews, newest first. */
export function Reviews({ kind, id }: { kind: ReviewKind; id: string }) {
  const summary = useLoad(() => listReviews(kind, id), `${kind}/${id}`)
  const data = summary.data
  const mine = data?.reviews.find((review) => review.mine)

  return (
    <section aria-labelledby={`reviews-${id}`} className="mt-6 border-t border-line pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`reviews-${id}`} className="text-base font-bold text-white">
          Reviews
        </h3>
        {data && data.average !== null && (
          <p className="flex items-center gap-2 text-sm text-mute">
            <Stars rating={data.average} />
            <span>
              <strong className="text-ink">{data.average.toFixed(1)}</strong> from {data.count} {data.count === 1 ? 'review' : 'reviews'}
            </span>
          </p>
        )}
      </div>

      {summary.error ? (
        <p role="alert" className="mt-3 text-sm text-signal">{summary.error}</p>
      ) : !data ? (
        <p className="mt-3 text-sm text-mute">Loading reviews…</p>
      ) : (
        <>
          <div className="mt-3">
            {/* Shown once the reviews load, so it starts from your saved review. */}
            <ReviewForm kind={kind} id={id} mine={mine} onSaved={summary.reload} />
          </div>
          {data.count === 0 ? (
            <p className="mt-4 text-sm text-mute">No reviews yet. Be the first to rate it.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.reviews.map((review) => (
                <li key={review.id} className="rounded-xl border border-line p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white">
                      {review.author}
                      {review.mine && <span className="ml-2 text-xs font-normal text-mute">(you)</span>}
                    </p>
                    <Stars rating={review.rating} className="h-3.5 w-3.5" />
                  </div>
                  {review.comment && <p className="mt-1.5 whitespace-pre-line break-words text-sm text-zinc-300">{review.comment}</p>}
                  <p className="mt-1.5 text-xs text-zinc-500">{reviewDate.format(review.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
