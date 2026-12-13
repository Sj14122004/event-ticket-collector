/**
 * The dashboard's API: events, bookings, bill splits, settings, notifications, rewards, perks and
 * analytics. Every call sends the HttpOnly session cookie (credentials: 'include').
 */

const API_BASE = `${import.meta.env.VITE_API_URL ?? ''}/api`

/** A failed API call. `message` is safe to show as-is; `fields` maps form fields to problems. */
export class ApiError extends Error {
  readonly code: string
  readonly status: number
  readonly fields: Record<string, string>

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

async function call<T>(path: string, method: Method = 'GET', body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'We can’t reach Encore right now. Check your connection and try again.')
  }
  if (response.ok) return (response.status === 204 ? undefined : await response.json()) as T

  const { error } = (await response.json().catch(() => ({}))) as { error?: { code?: string; message?: string; fields?: Record<string, string> } }
  // The session ran out: back to the login page.
  if (response.status === 401 && typeof window !== 'undefined') window.location.assign('/login')
  throw new ApiError(response.status, error?.code ?? 'UNKNOWN', error?.message ?? 'Something went wrong. Try again.', error?.fields)
}

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') search.set(key, String(value))
  const text = search.toString()
  return text ? `?${text}` : ''
}

const toDate = (value: string | Date) => new Date(value)

// Events, venues and cities

export const EVENT_CATEGORIES = ['concert', 'festival', 'conference', 'sports', 'theatre', 'comedy', 'exhibition', 'esports', 'nightlife'] as const
export type EventCategory = (typeof EVENT_CATEGORIES)[number]

export interface EncoreEvent {
  id: string
  code: string
  name: string
  description: string
  category: EventCategory
  startsAt: Date
  price: number
  seatsTotal: number
  seatsAvailable: number
  imageUrl: string
  createdBy: string | null
  venue: { id: string; name: string; area: string; city: string }
  saved: boolean
  isMine: boolean
  soldOut: boolean
}

export interface Venue {
  id: string
  name: string
  area: string
  city: string
}

export interface NearbyVenue extends Venue {
  distanceKm: number
}

export interface City {
  name: string
  /** The middle of the city's venues. */
  latitude: number
  longitude: number
}

const toEvent = (event: EncoreEvent): EncoreEvent => ({ ...event, startsAt: toDate(event.startsAt) })

export interface EventFilters {
  q?: string
  city?: string
  category?: EventCategory
}

export async function searchEvents(filters: EventFilters = {}): Promise<EncoreEvent[]> {
  const { events } = await call<{ events: EncoreEvent[] }>(`/events/search${query({ ...filters })}`)
  return events.map(toEvent)
}

export interface NewEvent {
  /** Unique event code; made up from the name when left out. */
  code?: string
  name: string
  description?: string
  category: EventCategory
  venueId: string
  startsAt: string
  price: number
  seats: number
}

export async function addEvent(details: NewEvent): Promise<EncoreEvent> {
  return toEvent((await call<{ event: EncoreEvent }>('/events', 'POST', details)).event)
}

/** Admins only: change an event's details (any of them). */
export async function updateEvent(id: string, changes: Partial<Omit<NewEvent, 'seats'>>): Promise<EncoreEvent> {
  return toEvent((await call<{ event: EncoreEvent }>(`/events/${encodeURIComponent(id)}`, 'PUT', changes)).event)
}

/** Admins only: add seats to both the total and what is still available. */
export async function addSeats(id: string, seats: number): Promise<EncoreEvent> {
  return toEvent((await call<{ event: EncoreEvent }>(`/events/${encodeURIComponent(id)}/add-seats`, 'POST', { seats })).event)
}

export const deleteEvent = (id: string) => call<void>(`/events/${encodeURIComponent(id)}`, 'DELETE')

export const saveEvent = (id: string) => call<void>(`/events/${encodeURIComponent(id)}/save`, 'PUT')
export const unsaveEvent = (id: string) => call<void>(`/events/${encodeURIComponent(id)}/save`, 'DELETE')

export async function listSaved(): Promise<EncoreEvent[]> {
  return (await call<{ events: EncoreEvent[] }>('/saved')).events.map(toEvent)
}

export async function listVenues(city?: string): Promise<Venue[]> {
  return (await call<{ venues: Venue[] }>(`/venues${query({ city })}`)).venues
}

export async function nearbyVenues(point: { latitude: number; longitude: number }, limit = 3): Promise<NearbyVenue[]> {
  return (await call<{ venues: NearbyVenue[] }>(`/venues/nearby${query({ ...point, limit })}`)).venues
}

/** A dance club with its upcoming club nights, which are booked like any event. */
export interface Club {
  /** The club's venue id. */
  id: string
  name: string
  area: string
  city: string
  music: string
  hours: string
  imageUrl: string
  nights: EncoreEvent[]
}

export async function listClubs(city?: string): Promise<Club[]> {
  const { clubs } = await call<{ clubs: Club[] }>(`/clubs${query({ city })}`)
  return clubs.map((club) => ({ ...club, nights: club.nights.map(toEvent) }))
}

export type ReviewKind = 'events' | 'clubs'

export interface Review {
  id: string
  author: string
  /** 1 to 5 stars. */
  rating: number
  comment: string
  createdAt: Date
  /** Written by you. */
  mine: boolean
}

export interface ReviewSummary {
  /** Mean rating to one decimal, or null with no reviews. */
  average: number | null
  count: number
  /** Newest first. */
  reviews: Review[]
}

const toReview = (review: Review): Review => ({ ...review, createdAt: new Date(review.createdAt) })
const reviewsPath = (kind: ReviewKind, id: string) => `/${kind}/${encodeURIComponent(id)}/reviews`

export async function listReviews(kind: ReviewKind, id: string): Promise<ReviewSummary> {
  const summary = await call<ReviewSummary>(reviewsPath(kind, id))
  return { ...summary, reviews: summary.reviews.map(toReview) }
}

/** Adds your review, or replaces the one you already wrote. */
export async function writeReview(kind: ReviewKind, id: string, review: { rating: number; comment: string }): Promise<Review> {
  return toReview((await call<{ review: Review }>(reviewsPath(kind, id), 'PUT', review)).review)
}

export async function listCities(): Promise<City[]> {
  return (await call<{ cities: City[] }>('/cities')).cities
}

// Bookings

export interface Booking {
  id: string
  passCode: string
  tickets: number
  unitPrice: number
  discount: number
  totalPrice: number
  promoCode: string | null
  /** pending: held while paying on Stripe; expired: the payment was abandoned or ran out of time. */
  status: 'pending' | 'confirmed' | 'cancelled' | 'expired'
  createdAt: Date
  cancelledAt: Date | null
  event: {
    id: string
    code: string
    name: string
    category: EventCategory
    startsAt: Date
    imageUrl: string | null
    venue: { name: string; area: string; city: string }
  }
}

const toBooking = (booking: Booking): Booking => ({
  ...booking,
  createdAt: toDate(booking.createdAt),
  cancelledAt: booking.cancelledAt ? toDate(booking.cancelledAt) : null,
  event: { ...booking.event, startsAt: toDate(booking.event.startsAt) },
})

export async function bookTickets(eventId: string, tickets: number, promoCode?: string): Promise<Booking> {
  const body = { tickets, promoCode: promoCode?.trim() || undefined }
  return toBooking((await call<{ booking: Booking }>(`/events/${encodeURIComponent(eventId)}/book`, 'POST', body)).booking)
}

export async function listMyBookings(): Promise<Booking[]> {
  return (await call<{ bookings: Booking[] }>('/bookings/me')).bookings.map(toBooking)
}

export interface Refund {
  amount: number
  withinDays: number
}

/** Cancels a booking; a booking paid through Stripe is refunded. */
export async function cancelBooking(id: string): Promise<{ booking: Booking; refund: Refund | null }> {
  const result = await call<{ booking: Booking; refund: Refund | null }>(`/bookings/${encodeURIComponent(id)}/cancel`, 'POST')
  return { booking: toBooking(result.booking), refund: result.refund }
}

// Payments (Stripe Checkout)

/** Whether tickets are paid for on Stripe (true) or booked straight away (false). */
export async function paymentsEnabled(): Promise<boolean> {
  return (await call<{ payments: { enabled: boolean } }>('/payments/config')).payments.enabled
}

/** Holds the seats and returns Stripe's payment page; free tickets come back already booked. */
export async function startCheckout(eventId: string, tickets: number, promoCode?: string): Promise<{ checkoutUrl: string } | { booking: Booking }> {
  const body = { tickets, promoCode: promoCode?.trim() || undefined }
  const result = await call<{ checkoutUrl?: string; booking?: Booking }>(`/events/${encodeURIComponent(eventId)}/checkout`, 'POST', body)
  return result.checkoutUrl ? { checkoutUrl: result.checkoutUrl } : { booking: toBooking(result.booking as Booking) }
}

/** Back from Stripe: asks how the payment went. */
export async function syncPayment(bookingId: string): Promise<Booking> {
  return toBooking((await call<{ booking: Booking }>(`/bookings/${encodeURIComponent(bookingId)}/payment/sync`, 'POST')).booking)
}

/** Left Stripe without paying: release the held seats. */
export async function abandonPayment(bookingId: string): Promise<void> {
  await call<void>(`/bookings/${encodeURIComponent(bookingId)}/payment/abandon`, 'POST')
}

// Squad bill splits

export interface BillSplit {
  id: string
  seats: number
  note: string
  host: { firstName: string }
  members: { firstName: string }[]
  seatsLeft: number
  full: boolean
  totalPrice: number
  shareEach: number
  isMine: boolean
  joined: boolean
  event: { id: string; name: string; startsAt: Date; price: number; imageUrl: string; venue: { name: string; area: string; city: string } }
}

const toSplit = (split: BillSplit): BillSplit => ({ ...split, event: { ...split.event, startsAt: toDate(split.event.startsAt) } })

export interface EventWithSplits {
  event: BillSplit['event']
  splits: BillSplit[]
}

export async function listOpenSplits(): Promise<EventWithSplits[]> {
  const { events } = await call<{ events: EventWithSplits[] }>('/splits')
  return events.map(({ event, splits }) => ({ event: { ...event, startsAt: toDate(event.startsAt) }, splits: splits.map(toSplit) }))
}

export async function listMySplits(): Promise<BillSplit[]> {
  return (await call<{ splits: BillSplit[] }>('/splits/mine')).splits.map(toSplit)
}

export async function askToSplit(eventId: string, seats: number, note: string): Promise<BillSplit> {
  return toSplit((await call<{ split: BillSplit }>('/splits', 'POST', { eventId, seats, note: note.trim() || undefined })).split)
}

export async function joinSplit(id: string): Promise<BillSplit> {
  return toSplit((await call<{ split: BillSplit }>(`/splits/${encodeURIComponent(id)}/join`, 'POST')).split)
}

export async function leaveSplit(id: string): Promise<BillSplit> {
  return toSplit((await call<{ split: BillSplit }>(`/splits/${encodeURIComponent(id)}/leave`, 'POST')).split)
}

export const closeSplit = (id: string) => call<void>(`/splits/${encodeURIComponent(id)}`, 'DELETE')

// Settings

export type Theme = 'dark' | 'light' | 'system'

export interface Settings {
  name: string
  email: string
  city: string | null
  theme: Theme
  hasPassword: boolean
}

export async function getSettings(): Promise<Settings> {
  return (await call<{ settings: Settings }>('/me/settings')).settings
}

export async function updateName(name: string): Promise<Settings> {
  return (await call<{ settings: Settings }>('/me/profile', 'PATCH', { name })).settings
}

export async function updateLocation(place: { city: string } | { latitude: number; longitude: number }): Promise<Settings> {
  return (await call<{ settings: Settings }>('/me/location', 'PUT', place)).settings
}

export async function updateTheme(theme: Theme): Promise<Settings> {
  return (await call<{ settings: Settings }>('/me/appearance', 'PUT', { theme })).settings
}

export const changePassword = (newPassword: string, currentPassword?: string) =>
  call<void>('/me/password', 'POST', { newPassword, currentPassword: currentPassword || undefined })

export const logOut = () => call<void>('/auth/logout', 'POST')

/** The browser's position, or an ApiError explaining why not. */
export function currentPosition(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new ApiError(0, 'GEOLOCATION', 'This browser can’t share its location. Choose a city instead.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      () => reject(new ApiError(0, 'GEOLOCATION', 'Location access was blocked. Allow it in the browser, or choose a city.')),
      { timeout: 10_000, maximumAge: 600_000 },
    )
  })
}

// Notifications

export interface AppNotification {
  id: string
  kind: 'booking_confirmed' | 'booking_cancelled' | 'event_reminder' | 'split_joined' | 'split_full' | 'security'
  title: string
  body: string
  link: string | null
  createdAt: Date
  read: boolean
}

export async function listNotifications(): Promise<{ notifications: AppNotification[]; unreadCount: number }> {
  const result = await call<{ notifications: AppNotification[]; unreadCount: number }>('/notifications')
  return { ...result, notifications: result.notifications.map((n) => ({ ...n, createdAt: toDate(n.createdAt) })) }
}

export const markNotificationRead = (id: string) => call<void>(`/notifications/${encodeURIComponent(id)}/read`, 'POST')
export const markAllNotificationsRead = () => call<void>('/notifications/read-all', 'POST')

// Rewards, perks and analytics

export interface Rewards {
  points: number
  tier: string
  perk: string
  nextTier: { name: string; at: number; pointsToGo: number } | null
}

export async function getRewards(): Promise<Rewards> {
  return (await call<{ rewards: Rewards }>('/rewards')).rewards
}

export interface Perks {
  draw: { closesAt: Date; entered: boolean; entries: number }
  raffle: { closesAt: Date; entered: boolean }
  offer: { code: string; percentOff: number }
}

const toPerks = (perks: Perks): Perks => ({
  ...perks,
  draw: { ...perks.draw, closesAt: toDate(perks.draw.closesAt) },
  raffle: { ...perks.raffle, closesAt: toDate(perks.raffle.closesAt) },
})

export async function getPerks(): Promise<Perks> {
  return toPerks((await call<{ perks: Perks }>('/perks')).perks)
}

export async function enterContest(contest: 'draw' | 'raffle'): Promise<Perks> {
  return toPerks((await call<{ perks: Perks }>(`/perks/${contest}/enter`, 'POST')).perks)
}

export interface Analytics {
  totals: { bookings: number; tickets: number; spent: number; saved: number; upcoming: number; attended: number }
  byMonth: { month: string; tickets: number; spent: number }[]
  byCategory: { category: EventCategory; tickets: number; spent: number }[]
}

export async function getAnalytics(): Promise<Analytics> {
  return (await call<{ analytics: Analytics }>('/analytics')).analytics
}

/** "₹1,499" (no paise when whole). */
export const rupees = (amount: number) =>
  `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`

export interface AssistantEvent {
  id: string
  name: string
  category: string
  startsAt: string
  price: number
  venue: string
  city: string
  imageUrl: string
  soldOut: boolean
}

export interface AssistantReply {
  text: string
  events: AssistantEvent[]
  links: { label: string; to: string }[]
  suggestions: string[]
}

/** Asks the in-app assistant. It answers from Encore's own data: no outside AI service. */
export async function askAssistant(message: string): Promise<AssistantReply> {
  const { reply } = await call<{ reply: AssistantReply }>('/assistant', 'POST', { message })
  return reply
}
