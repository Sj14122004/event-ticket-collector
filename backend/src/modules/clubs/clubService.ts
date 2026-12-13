import type { EventService, EventView } from '../events/eventService'
import type { Actor } from '../events/eventTypes'

/** A dance club: a venue with a music style, opening hours and a picture. */
export interface Club {
  /** The club's venue id: club nights are events at this venue. */
  id: string
  name: string
  area: string
  city: string
  music: string
  hours: string
  imageUrl: string
}

export interface ClubWithNights extends Club {
  /** Upcoming club nights, soonest first, booked like any event. */
  nights: EventView[]
}

export interface ClubRepository {
  /** Every club, or the clubs in one city (any case), by name. */
  list(city?: string): Promise<Club[]>
}

export class ClubService {
  private readonly deps: { clubs: ClubRepository; events: EventService }

  constructor(deps: { clubs: ClubRepository; events: EventService }) {
    this.deps = deps
  }

  async list(viewer: Actor, { city }: { city?: string } = {}): Promise<ClubWithNights[]> {
    const [clubs, upcoming] = await Promise.all([this.deps.clubs.list(city), this.deps.events.listUpcoming(viewer, { city })])
    return clubs.map((club) => ({ ...club, nights: upcoming.filter((event) => event.venue.id === club.id) }))
  }
}
