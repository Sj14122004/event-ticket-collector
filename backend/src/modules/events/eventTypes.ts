import type { UserRole } from '../auth/tokenService'

export const EVENT_CATEGORIES = ['concert', 'festival', 'conference', 'sports', 'theatre', 'comedy', 'exhibition', 'esports', 'nightlife'] as const
export type EventCategory = (typeof EVENT_CATEGORIES)[number]

/** Who is asking: needed to decide what they may change, and what is theirs or saved. */
export interface Actor {
  id: string
  role: UserRole
}

export interface Venue {
  id: string
  name: string
  area: string
  city: string
  latitude: number
  longitude: number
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

/** An event as stored, seen by one viewer. */
export interface EventRecord {
  id: string
  code: string
  name: string
  description: string
  category: EventCategory
  startsAt: Date
  price: number
  seatsTotal: number
  seatsAvailable: number
  imageUrl: string | null
  createdBy: string | null
  venue: Venue
  /** Bookmarked by the viewer. */
  saved: boolean
}

export interface NewEventRow {
  code: string
  name: string
  description: string
  category: EventCategory
  venueId: string
  startsAt: Date
  price: number
  seats: number
  imageUrl: string | null
  createdBy: string | null
}

export type EventChanges = Partial<Omit<NewEventRow, 'seats' | 'createdBy'>>

export interface EventSearch {
  q?: string
  venue?: string
  category?: EventCategory
  city?: string
  from?: Date
  to?: Date
  minPrice?: number
  maxPrice?: number
}

export interface EventRepository {
  /** Returns the new id; throws EventCodeTakenError if the code is in use. */
  insert(event: NewEventRow): Promise<string>
  find(id: string, viewerId: string): Promise<EventRecord | null>
  /** Events starting after `after`, soonest first. */
  search(filters: EventSearch & { after: Date }, viewerId: string): Promise<EventRecord[]>
  /** Throws EventCodeTakenError if the new code is in use. */
  update(id: string, changes: EventChanges): Promise<void>
  addSeats(id: string, seats: number): Promise<void>
  /** Saving twice changes nothing. */
  save(eventId: string, userId: string): Promise<void>
  unsave(eventId: string, userId: string): Promise<void>
  /** The user's saved events, soonest first. */
  listSaved(userId: string): Promise<EventRecord[]>
  /** Returns false, deleting nothing, while the event has confirmed bookings. */
  delete(id: string): Promise<boolean>
}

export interface VenueRepository {
  find(id: string): Promise<Venue | null>
  list(city?: string): Promise<Venue[]>
  /** Every city with a venue, or with `withUpcomingEvents` only those where an event is still to come. */
  cities(options?: { withUpcomingEvents?: boolean }): Promise<City[]>
  nearest(point: { latitude: number; longitude: number }, limit: number): Promise<NearbyVenue[]>
}
