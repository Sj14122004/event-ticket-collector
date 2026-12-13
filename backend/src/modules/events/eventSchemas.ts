import { z } from 'zod'
import { EVENT_CATEGORIES } from './eventTypes'

const MAX_PRICE = 1_000_000
const MAX_SEATS = 100_000

/** Query strings arrive as text; a blank one counts as not given. */
const blankAsMissing = (value: unknown) => (value === '' ? undefined : value)

const category = z.enum(EVENT_CATEGORIES, { error: `Choose one of: ${EVENT_CATEGORIES.join(', ')}.` })
const dateTime = z.iso.datetime({ offset: true, error: 'Use a date and time like 2027-01-31T19:00:00Z.' }).transform((value) => new Date(value))
const price = z.number({ error: 'Enter a price.' }).min(0, 'The price can’t be negative.').max(MAX_PRICE, 'That price is too high.')
const seats = z.number({ error: 'Enter a number of seats.' }).int('Use a whole number.').min(1, 'Add at least 1 seat.').max(MAX_SEATS, `Use ${MAX_SEATS} or fewer.`)

/** Only https pictures or the app's own: no javascript: or data: links. */
const imageUrl = z
  .string()
  .trim()
  .max(500, 'That link is too long.')
  .refine((url) => /^https:\/\/[^\s"'<>]+$/i.test(url) || (/^\/images\/[\w./-]+$/.test(url) && !url.includes('..')), 'Use an https:// link to a picture.')

const eventFields = {
  code: z.string().trim().regex(/^[A-Za-z0-9-]{2,40}$/, 'Use 2–40 letters, numbers or dashes.'),
  name: z.string({ error: 'Enter the event’s name.' }).trim().min(2, 'Enter the event’s name.').max(120, 'Use 120 characters or fewer.'),
  description: z.string().trim().max(2000, 'Use 2000 characters or fewer.'),
  category,
  venueId: z.uuid({ error: 'Choose a venue from the list.' }),
  startsAt: dateTime,
  price,
  imageUrl,
}

/** Unknown fields (such as createdBy) are dropped, never stored. */
export const createEventSchema = z.object({
  ...eventFields,
  code: eventFields.code.optional(),
  description: eventFields.description.optional(),
  imageUrl: eventFields.imageUrl.optional(),
  seats,
})

export const updateEventSchema = z.object(eventFields).partial()

export const addSeatsSchema = z.object({ seats })

export const eventSearchSchema = z.object({
  q: z.preprocess(blankAsMissing, z.string().trim().max(100).optional()),
  venue: z.preprocess(blankAsMissing, z.string().trim().max(120).optional()),
  city: z.preprocess(blankAsMissing, z.string().trim().max(60).optional()),
  category: z.preprocess(blankAsMissing, category.optional()),
  from: z.preprocess(blankAsMissing, dateTime.optional()),
  to: z.preprocess(blankAsMissing, dateTime.optional()),
  minPrice: z.preprocess(blankAsMissing, z.coerce.number({ error: 'Use a number.' }).min(0).max(MAX_PRICE).optional()),
  maxPrice: z.preprocess(blankAsMissing, z.coerce.number({ error: 'Use a number.' }).min(0).max(MAX_PRICE).optional()),
})

export const cityFilterSchema = eventSearchSchema.pick({ city: true })

export const nearbySchema = z.object({
  latitude: z.coerce.number({ error: 'Use a number.' }).min(-90).max(90),
  longitude: z.coerce.number({ error: 'Use a number.' }).min(-180).max(180),
  limit: z.preprocess(blankAsMissing, z.coerce.number().int().min(1).max(20).default(5)),
})
