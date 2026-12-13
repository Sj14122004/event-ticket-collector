import { randomBytes } from 'node:crypto'
import { EventCodeTakenError, EventHasBookingsError, ForbiddenError, NotFoundError, ValidationError } from '../../shared/errors'
import type {
  Actor,
  City,
  EventCategory,
  EventChanges,
  EventRecord,
  EventRepository,
  EventSearch,
  NearbyVenue,
  Venue,
  VenueRepository,
} from './eventTypes'

/** The picture shown for an event that has none of its own, by category. */
const CATEGORY_IMAGES: Record<EventCategory, string> = {
  concert: 'concert',
  festival: 'music-festivals',
  conference: 'conferences',
  sports: 'sports',
  theatre: 'theatre',
  comedy: 'standup',
  exhibition: 'art-exhibitions-and-museums',
  esports: 'esports',
  nightlife: 'nightlife',
}

/** An event's own picture, or its category's. */
export const eventImage = (category: EventCategory, imageUrl: string | null) => imageUrl ?? `/images/events/${CATEGORY_IMAGES[category]}.webp`

export interface EventInput {
  /** Leave out to have one made up from the name. */
  code?: string
  name: string
  description?: string
  category: EventCategory
  venueId: string
  startsAt: Date
  price: number
  seats: number
  imageUrl?: string
}

export type EventUpdate = Partial<Omit<EventInput, 'seats'>>

/** An event as the API shows it to one person. */
export interface EventView extends Omit<EventRecord, 'imageUrl' | 'venue'> {
  imageUrl: string
  venue: Omit<Venue, 'latitude' | 'longitude'>
  /** The viewer created it, so may change it. */
  isMine: boolean
  soldOut: boolean
}

export interface EventServiceDependencies {
  events: EventRepository
  venues: VenueRepository
  now?: () => Date
}

const normaliseCode = (code: string) => code.trim().toUpperCase()

/** "Neon Tides Live" -> "NEONTI-4F2A". */
function makeCode(name: string): string {
  const stem = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'EVENT'
  return `${stem}-${randomBytes(2).toString('hex').toUpperCase()}`
}

/** Events and venues: browsing for everyone signed in; adding and changing events for admins only. */
export class EventService {
  private readonly deps: EventServiceDependencies

  constructor(deps: EventServiceDependencies) {
    this.deps = deps
  }

  async listUpcoming(viewer: Actor, { city }: { city?: string } = {}): Promise<EventView[]> {
    return this.search(viewer, { city })
  }

  async search(viewer: Actor, filters: EventSearch): Promise<EventView[]> {
    const found = await this.deps.events.search({ ...filters, after: this.now() }, viewer.id)
    return found.map((event) => this.toView(event, viewer))
  }

  async get(viewer: Actor, id: string): Promise<EventView> {
    return this.toView(await this.requireEvent(id, viewer), viewer)
  }

  async create(actor: Actor, input: EventInput): Promise<EventView> {
    this.requireAdmin(actor)
    await this.checkVenue(input.venueId)
    this.checkStartsInFuture(input.startsAt)
    const row = {
      name: input.name.trim(),
      description: input.description?.trim() ?? '',
      category: input.category,
      venueId: input.venueId,
      startsAt: input.startsAt,
      price: input.price,
      seats: input.seats,
      imageUrl: input.imageUrl ?? null,
      createdBy: actor.id,
    }

    let id: string | undefined
    if (input.code) {
      id = await this.deps.events.insert({ ...row, code: normaliseCode(input.code) })
    } else {
      // A made-up code can, rarely, clash: try a few.
      for (let attempt = 0; attempt < 5 && !id; attempt++) {
        try {
          id = await this.deps.events.insert({ ...row, code: makeCode(row.name) })
        } catch (error) {
          if (!(error instanceof EventCodeTakenError)) throw error
        }
      }
      if (!id) throw new EventCodeTakenError()
    }
    return this.get(actor, id)
  }

  async update(actor: Actor, id: string, changes: EventUpdate): Promise<EventView> {
    await this.requireEventForAdmin(actor, id)
    if (changes.venueId) await this.checkVenue(changes.venueId)
    if (changes.startsAt) this.checkStartsInFuture(changes.startsAt)
    const row: EventChanges = {
      ...changes,
      code: changes.code === undefined ? undefined : normaliseCode(changes.code),
      name: changes.name?.trim(),
      description: changes.description?.trim(),
    }
    await this.deps.events.update(id, row)
    return this.get(actor, id)
  }

  async addSeats(actor: Actor, id: string, seats: number): Promise<EventView> {
    await this.requireEventForAdmin(actor, id)
    await this.deps.events.addSeats(id, seats)
    return this.get(actor, id)
  }

  async remove(actor: Actor, id: string): Promise<void> {
    await this.requireEventForAdmin(actor, id)
    if (!(await this.deps.events.delete(id))) throw new EventHasBookingsError()
  }

  async save(viewer: Actor, id: string): Promise<void> {
    await this.requireEvent(id, viewer)
    await this.deps.events.save(id, viewer.id)
  }

  async unsave(viewer: Actor, id: string): Promise<void> {
    await this.requireEvent(id, viewer)
    await this.deps.events.unsave(id, viewer.id)
  }

  async listSaved(viewer: Actor): Promise<EventView[]> {
    return (await this.deps.events.listSaved(viewer.id)).map((event) => this.toView(event, viewer))
  }

  /** Cities with at least one upcoming event, for the location picker. */
  cities(): Promise<City[]> {
    return this.deps.venues.cities({ withUpcomingEvents: true })
  }

  venues(city?: string): Promise<Venue[]> {
    return this.deps.venues.list(city)
  }

  nearbyVenues(point: { latitude: number; longitude: number }, limit = 5): Promise<NearbyVenue[]> {
    return this.deps.venues.nearest(point, limit)
  }

  private toView({ venue, imageUrl, ...event }: EventRecord, viewer: Actor): EventView {
    return {
      ...event,
      imageUrl: eventImage(event.category, imageUrl),
      venue: { id: venue.id, name: venue.name, area: venue.area, city: venue.city },
      isMine: event.createdBy === viewer.id,
      soldOut: event.seatsAvailable === 0,
    }
  }

  private async requireEvent(id: string, viewer: Actor): Promise<EventRecord> {
    const event = await this.deps.events.find(id, viewer.id)
    if (!event) throw new NotFoundError('That event was not found.')
    return event
  }

  /** Only admins add, edit or delete events, or add seats. */
  private requireAdmin(actor: Actor): void {
    if (actor.role !== 'admin') throw new ForbiddenError('Only admins can add or change events.')
  }

  /** The event, for an admin to change; NotFound first, so a missing event reads the same for everyone. */
  private async requireEventForAdmin(actor: Actor, id: string): Promise<EventRecord> {
    const event = await this.requireEvent(id, actor)
    this.requireAdmin(actor)
    return event
  }

  private async checkVenue(venueId: string) {
    if (!(await this.deps.venues.find(venueId))) throw new ValidationError({ venueId: 'Choose a venue from the list.' })
  }

  private checkStartsInFuture(startsAt: Date) {
    if (startsAt.getTime() <= this.now().getTime()) throw new ValidationError({ startsAt: 'Choose a date and time in the future.' })
  }

  private now(): Date {
    return this.deps.now ? this.deps.now() : new Date()
  }
}
