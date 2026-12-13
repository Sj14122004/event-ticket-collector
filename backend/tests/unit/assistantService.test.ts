import { AssistantService, type AssistantSources } from '../../src/modules/assistant/assistantService'
import type { BookingView } from '../../src/modules/bookings/bookingTypes'
import type { EventView } from '../../src/modules/events/eventService'
import type { EventSearch } from '../../src/modules/events/eventTypes'
import type { Rewards } from '../../src/modules/insights/insightsService'

const viewer = { id: 'user-1', role: 'user' as const }
/** Wednesday 16 Dec 2026, 10:00 in India. */
const NOW = new Date('2026-12-16T04:30:00Z')

function event(name: string, overrides: Partial<EventView> = {}): EventView {
  return {
    id: `id-${name}`,
    code: name.toUpperCase(),
    name,
    description: '',
    category: 'concert',
    startsAt: new Date('2026-12-19T14:30:00Z'),
    price: 999,
    seatsTotal: 100,
    seatsAvailable: 40,
    imageUrl: '/images/events/concert.webp',
    createdBy: null,
    venue: { id: 'v1', name: 'Phoenix Arena', area: 'Viman Nagar', city: 'Pune' },
    saved: false,
    isMine: false,
    soldOut: false,
    ...overrides,
  }
}

function booking(name: string, overrides: Partial<BookingView> = {}): BookingView {
  return {
    id: `b-${name}`,
    passCode: `ENC-${name.toUpperCase().slice(0, 8)}`,
    tickets: 2,
    unitPrice: 999,
    discount: 0,
    totalPrice: 1998,
    promoCode: null,
    status: 'confirmed',
    createdAt: new Date('2026-12-01T00:00:00Z'),
    cancelledAt: null,
    event: {
      id: `id-${name}`,
      code: name.toUpperCase(),
      name,
      category: 'concert',
      startsAt: new Date('2026-12-19T14:30:00Z'),
      imageUrl: null,
      venue: { name: 'Phoenix Arena', area: 'Viman Nagar', city: 'Pune' },
    },
    ...overrides,
  }
}

function setUp(sources: Partial<AssistantSources> = {}) {
  const searches: EventSearch[] = []
  const all: AssistantSources = {
    searchEvents: async (_viewer, filters) => {
      searches.push(filters)
      return [event('Neon Tides')]
    },
    myBookings: async () => [],
    rewards: async (): Promise<Rewards> => ({ points: 120, tier: 'Bronze', perk: 'Early access to new events', nextTier: { name: 'Silver', at: 500, pointsToGo: 380 } }),
    cities: async () => [
      { name: 'Pune', latitude: 18.5, longitude: 73.8 },
      { name: 'Mumbai', latitude: 19, longitude: 72.8 },
      { name: 'Bengaluru', latitude: 12.9, longitude: 77.6 },
    ],
    ...sources,
  }
  return { assistant: new AssistantService({ sources: all, now: () => NOW }), searches }
}

describe('AssistantService', () => {
  it('says hello and lists what it can help with', async () => {
    const { assistant } = setUp()
    const reply = await assistant.reply(viewer, 'hi')
    expect(reply.text).toMatch(/hi/i)
    expect(reply.suggestions.length).toBeGreaterThan(0)
  })

  it('tells people about the promo code', async () => {
    const { assistant } = setUp()
    const reply = await assistant.reply(viewer, 'any discount codes?')
    expect(reply.text).toContain('FLASH20')
    expect(reply.text).toContain('20%')
  })

  it('finds events by category, city and weekend', async () => {
    const { assistant, searches } = setUp()
    const reply = await assistant.reply(viewer, 'Concerts in pune this weekend?')

    expect(searches).toEqual([
      {
        category: 'concert',
        city: 'Pune',
        from: new Date('2026-12-18T18:30:00Z'),
        to: new Date('2026-12-20T18:29:59.999Z'),
      },
    ])
    expect(reply.events.map((e) => e.name)).toEqual(['Neon Tides'])
    expect(reply.events[0]).toMatchObject({ id: 'id-Neon Tides', price: 999, city: 'Pune', venue: 'Phoenix Arena', soldOut: false })
  })

  it('understands a price limit and other words for a category', async () => {
    const { assistant, searches } = setUp()
    await assistant.reply(viewer, 'stand-up shows under ₹800')
    expect(searches).toEqual([{ category: 'comedy', maxPrice: 800 }])
  })

  it('finds events happening today', async () => {
    const { assistant, searches } = setUp()
    await assistant.reply(viewer, "what's on today")
    expect(searches).toEqual([{ from: NOW, to: new Date('2026-12-16T18:29:59.999Z') }])
  })

  it('says so when no event matches', async () => {
    const { assistant } = setUp({ searchEvents: async () => [] })
    const reply = await assistant.reply(viewer, 'festivals in Mumbai')
    expect(reply.text).toMatch(/no .*festival/i)
    expect(reply.events).toEqual([])
  })

  it("lists the user's upcoming tickets with their pass codes, skipping cancelled and past ones", async () => {
    const { assistant } = setUp({
      myBookings: async () => [
        booking('Neon Tides'),
        booking('Old Show', { event: { ...booking('Old Show').event, startsAt: new Date('2026-12-01T00:00:00Z') } }),
        booking('Dropped', { status: 'cancelled' }),
      ],
    })
    const reply = await assistant.reply(viewer, 'show my tickets')
    expect(reply.text).toContain('Neon Tides')
    expect(reply.text).toContain('ENC-NEON TID')
    expect(reply.text).not.toContain('Old Show')
    expect(reply.text).not.toContain('Dropped')
    expect(reply.links).toContainEqual({ label: 'Open tickets', to: '/dashboard/tickets' })
  })

  it('says when there are no upcoming tickets', async () => {
    const { assistant } = setUp()
    const reply = await assistant.reply(viewer, 'my bookings')
    expect(reply.text).toMatch(/no upcoming tickets/i)
  })

  it("gives the user's tier, points and what the next tier needs", async () => {
    const { assistant } = setUp()
    const reply = await assistant.reply(viewer, 'what tier am I?')
    expect(reply.text).toContain('Bronze')
    expect(reply.text).toContain('120')
    expect(reply.text).toContain('380')
    expect(reply.text).toContain('Silver')
  })

  it('explains how to split the bill', async () => {
    const { assistant } = setUp()
    const reply = await assistant.reply(viewer, 'how do I split the bill with friends')
    expect(reply.text).toMatch(/squad/i)
    expect(reply.links).toContainEqual({ label: 'Open Squad bill', to: '/dashboard/squad' })
  })

  it('explains the booking rules', async () => {
    const { assistant } = setUp()
    const reply = await assistant.reply(viewer, 'how many tickets can I book?')
    expect(reply.text).toContain('10')
  })

  it("admits when it doesn't understand, and suggests questions", async () => {
    const { assistant, searches } = setUp()
    const reply = await assistant.reply(viewer, 'qwzx plorp')
    expect(reply.text).toMatch(/not sure/i)
    expect(reply.suggestions.length).toBeGreaterThan(0)
    expect(searches).toEqual([])
  })
})
