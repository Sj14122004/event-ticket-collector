import { EventService } from '../../src/modules/events/eventService'
import { PgEventRepository } from '../../src/modules/events/pgEventRepository'
import { PgVenueRepository } from '../../src/modules/events/pgVenueRepository'
import { EventCodeTakenError, ForbiddenError, NotFoundError, ValidationError } from '../../src/shared/errors'
import { createPeople, eventInput, inDays, venueIn } from '../support/eventFixtures'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

describe('EventService on PostgreSQL', () => {
  let db: TestDatabase
  let events: EventService
  let people: Awaited<ReturnType<typeof createPeople>>
  let mumbai: string
  let delhi: string

  beforeAll(async () => {
    db = await createTestDatabase()
    events = new EventService({ events: new PgEventRepository(db.pool), venues: new PgVenueRepository(db.pool) })
  })
  beforeEach(async () => {
    await db.reset()
    people = await createPeople(db.pool)
    mumbai = await venueIn(db.pool, 'Mumbai')
    delhi = await venueIn(db.pool, 'Delhi')
  })
  afterAll(() => db.close())

  describe('adding events', () => {
    it('lets an admin add an event, which is then listed as upcoming', async () => {
      const created = await events.create(people.admin, eventInput(mumbai))

      expect(created).toMatchObject({
        code: 'NEON-LIVE',
        name: 'Neon Tides Live',
        category: 'concert',
        price: 1499,
        seatsTotal: 200,
        seatsAvailable: 200,
        venue: { id: mumbai, city: 'Mumbai' },
        isMine: true,
        saved: false,
        imageUrl: '/images/events/concert.webp',
      })
      const listed = await events.listUpcoming(people.ravi)
      expect(listed.map((event) => event.id)).toContain(created.id)
      expect(listed.find((event) => event.id === created.id)?.isMine).toBe(false)
    })

    it('refuses to let anyone but an admin add an event', async () => {
      await expect(events.create(people.priya, eventInput(mumbai))).rejects.toBeInstanceOf(ForbiddenError)
      expect(await events.listUpcoming(people.priya)).toEqual([])
    })

    it('refuses a second event with the same code, whatever its case', async () => {
      await events.create(people.admin, eventInput(mumbai))
      await expect(events.create(people.admin, eventInput(mumbai, { code: 'neon-live' }))).rejects.toBeInstanceOf(EventCodeTakenError)
    })

    it('makes up a unique code when none is given', async () => {
      const first = await events.create(people.admin, eventInput(mumbai, { code: undefined }))
      const second = await events.create(people.admin, eventInput(mumbai, { code: undefined }))
      expect(first.code).toMatch(/^[A-Z0-9-]{6,}$/)
      expect(second.code).not.toBe(first.code)
    })

    it('refuses an event that has already started', async () => {
      await expect(events.create(people.admin, eventInput(mumbai, { startsAt: inDays(-1) }))).rejects.toBeInstanceOf(ValidationError)
    })

    it('refuses a venue that does not exist', async () => {
      await expect(events.create(people.admin, eventInput('00000000-0000-4000-8000-000000000000'))).rejects.toBeInstanceOf(ValidationError)
    })
  })

  describe('listing and searching', () => {
    beforeEach(async () => {
      await events.create(people.admin, eventInput(mumbai, { code: 'JAZZ', name: 'Midnight Brass Jazz', category: 'concert', price: 800, startsAt: inDays(3) }))
      await events.create(people.admin, eventInput(delhi, { code: 'DERBY', name: 'City Derby Final', category: 'sports', price: 550, startsAt: inDays(12) }))
      await events.create(people.admin, eventInput(mumbai, { code: 'LAUGH', name: 'Laughter and Lament', category: 'comedy', price: 300, startsAt: inDays(6) }))
      // An event that has already happened, put straight into the table.
      await db.pool.query(
        `INSERT INTO events (code, name, category, venue_id, starts_at, price, seats_total, seats_available)
         VALUES ('OLD', 'Last Year Gala', 'concert', $1, now() - interval '30 days', 100, 10, 10)`,
        [mumbai],
      )
    })

    const names = (list: { name: string }[]) => list.map((event) => event.name)

    it('lists only upcoming events, soonest first', async () => {
      expect(names(await events.listUpcoming(people.priya))).toEqual(['Midnight Brass Jazz', 'Laughter and Lament', 'City Derby Final'])
    })

    it('narrows the list to a city', async () => {
      expect(names(await events.listUpcoming(people.priya, { city: 'Delhi' }))).toEqual(['City Derby Final'])
    })

    it('searches by name, venue, category, city, dates and price', async () => {
      expect(names(await events.search(people.priya, { q: 'derby' }))).toEqual(['City Derby Final'])
      expect(names(await events.search(people.priya, { category: 'comedy' }))).toEqual(['Laughter and Lament'])
      expect(names(await events.search(people.priya, { city: 'Mumbai' }))).toEqual(['Midnight Brass Jazz', 'Laughter and Lament'])
      expect(names(await events.search(people.priya, { from: inDays(5), to: inDays(7) }))).toEqual(['Laughter and Lament'])
      expect(names(await events.search(people.priya, { minPrice: 500, maxPrice: 900 }))).toEqual(['Midnight Brass Jazz', 'City Derby Final'])
      const { rows } = await db.pool.query<{ name: string }>('SELECT name FROM venues WHERE id = $1', [delhi])
      expect(names(await events.search(people.priya, { venue: rows[0].name.slice(0, 5) }))).toEqual(['City Derby Final'])
    })

    it('finds text in either the event or the venue name', async () => {
      const { rows } = await db.pool.query<{ name: string }>('SELECT name FROM venues WHERE id = $1', [delhi])
      expect(names(await events.search(people.priya, { q: rows[0].name.toUpperCase() }))).toEqual(['City Derby Final'])
    })

    it('never returns past events from a search', async () => {
      expect(names(await events.search(people.priya, { q: 'gala' }))).toEqual([])
    })
  })

  describe('changing events', () => {
    let eventId: string
    beforeEach(async () => {
      eventId = (await events.create(people.admin, eventInput(mumbai))).id
    })

    it('lets an admin update an event', async () => {
      const updated = await events.update(people.admin, eventId, { name: 'Neon Tides: Encore', price: 1999 })
      expect(updated).toMatchObject({ name: 'Neon Tides: Encore', price: 1999, code: 'NEON-LIVE' })
    })

    it('stops normal users from changing, adding seats to or deleting it', async () => {
      await expect(events.update(people.ravi, eventId, { name: 'Mine now' })).rejects.toBeInstanceOf(ForbiddenError)
      await expect(events.addSeats(people.ravi, eventId, 10)).rejects.toBeInstanceOf(ForbiddenError)
      await expect(events.remove(people.ravi, eventId)).rejects.toBeInstanceOf(ForbiddenError)
    })

    it('stops a normal user even from changing an event they added before events became admin-only', async () => {
      await db.pool.query('UPDATE events SET created_by = $2 WHERE id = $1', [eventId, people.priya.id])

      await expect(events.update(people.priya, eventId, { name: 'Mine now' })).rejects.toBeInstanceOf(ForbiddenError)
      await expect(events.addSeats(people.priya, eventId, 10)).rejects.toBeInstanceOf(ForbiddenError)
      await expect(events.remove(people.priya, eventId)).rejects.toBeInstanceOf(ForbiddenError)
    })

    it('refuses to take another event’s code', async () => {
      await events.create(people.admin, eventInput(mumbai, { code: 'TAKEN' }))
      await expect(events.update(people.admin, eventId, { code: 'taken' })).rejects.toBeInstanceOf(EventCodeTakenError)
    })

    it('adds seats to both the total and what is still available', async () => {
      await expect(events.addSeats(people.admin, eventId, 50)).resolves.toMatchObject({ seatsTotal: 250, seatsAvailable: 250 })
    })

    it('deletes an event', async () => {
      await events.remove(people.admin, eventId)
      await expect(events.get(people.priya, eventId)).rejects.toBeInstanceOf(NotFoundError)
    })

    it('answers NotFound for an event that does not exist', async () => {
      const missing = '00000000-0000-4000-8000-000000000000'
      await expect(events.get(people.priya, missing)).rejects.toBeInstanceOf(NotFoundError)
      await expect(events.get(people.priya, 'not-a-uuid')).rejects.toBeInstanceOf(NotFoundError)
      await expect(events.update(people.admin, missing, { name: 'x' })).rejects.toBeInstanceOf(NotFoundError)
    })
  })

  describe('venues', () => {
    it('lists only the cities that have an upcoming event, with their centres', async () => {
      await events.create(people.admin, eventInput(mumbai))
      await db.pool.query(
        `INSERT INTO events (code, name, category, venue_id, starts_at, price, seats_total, seats_available)
         VALUES ('OLD-SHOW', 'Old Show', 'concert', $1, now() - interval '1 day', 500, 10, 10)`,
        [delhi],
      )

      const cities = await events.cities()

      expect(cities).toEqual([{ name: 'Mumbai', latitude: expect.any(Number), longitude: expect.any(Number) }])
    })

    it('finds the venues nearest a point, closest first, with the distance', async () => {
      const nearBandra = await events.nearbyVenues({ latitude: 19.06, longitude: 72.83 }, 3)
      expect(nearBandra).toHaveLength(3)
      expect(nearBandra.every((venue) => venue.city === 'Mumbai')).toBe(true)
      expect(nearBandra[0].distanceKm).toBeLessThanOrEqual(nearBandra[1].distanceKm)
      expect(nearBandra[0].distanceKm).toBeLessThan(5)
    })

    it('lists venues for the add-event form, optionally in one city', async () => {
      const inPune = await events.venues('Pune')
      expect(inPune.length).toBeGreaterThan(0)
      expect(inPune.every((venue) => venue.city === 'Pune')).toBe(true)
    })
  })
})
