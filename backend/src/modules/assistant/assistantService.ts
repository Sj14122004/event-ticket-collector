import type { BookingView } from '../bookings/bookingTypes'
import { MAX_TICKETS_PER_BOOKING, PROMO_CODES } from '../bookings/bookingService'
import type { EventView } from '../events/eventService'
import type { Actor, City, EventCategory, EventSearch } from '../events/eventTypes'
import { nextContestClose, TIERS, type Rewards } from '../insights/insightsService'

/** What the assistant reads. No AI service: every answer comes from the app's own data and rules. */
export interface AssistantSources {
  searchEvents(viewer: Actor, filters: EventSearch): Promise<EventView[]>
  myBookings(viewer: Actor): Promise<BookingView[]>
  rewards(userId: string): Promise<Rewards>
  cities(): Promise<City[]>
}

export interface AssistantEvent {
  id: string
  name: string
  category: EventCategory
  startsAt: Date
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

export interface AssistantServiceDependencies {
  sources: AssistantSources
  now?: () => Date
}

const SUGGESTIONS = ['Concerts this weekend', 'Show my tickets', 'Any discount codes?', 'How do I split the bill?', 'What tier am I?']
const MAX_EVENTS_SHOWN = 5
const IST_OFFSET_MS = 330 * 60 * 1000

/** Words people use for each category, checked in this order (esports before sports). */
const CATEGORY_WORDS: [EventCategory, RegExp][] = [
  ['esports', /\b(e-?sports?|gaming|tournaments?)\b/],
  ['nightlife', /\b(clubs?|clubbing|night ?clubs?|nightlife|club nights?|dancing|dance)\b/],
  ['comedy', /\b(comedy|comedians?|stand[- ]?up|jokes?)\b/],
  ['concert', /\b(concerts?|gigs?|music|bands?|singers?|dj)\b/],
  ['festival', /\b(festivals?|fests?)\b/],
  ['conference', /\b(conferences?|conf|summits?|meetups?|tech talks?|workshops?)\b/],
  ['sports', /\b(sports?|matches|match|cricket|football|marathons?|ipl)\b/],
  ['theatre', /\b(theatre|theater|plays?|drama|musicals?)\b/],
  ['exhibition', /\b(exhibitions?|expos?|art|gallery|galleries|museums?)\b/],
]

const CATEGORY_PLURAL: Record<EventCategory, string> = {
  concert: 'concerts',
  festival: 'festivals',
  conference: 'conferences',
  sports: 'sports events',
  theatre: 'theatre shows',
  comedy: 'comedy shows',
  exhibition: 'exhibitions',
  esports: 'esports events',
  nightlife: 'club nights',
}

const CITY_ALIASES: Record<string, string> = { bangalore: 'bengaluru', bombay: 'mumbai', 'new delhi': 'delhi', poona: 'pune' }

const PATHS = {
  discover: '/dashboard/discover',
  tickets: '/dashboard/tickets',
  saved: '/dashboard/saved',
  perks: '/dashboard/perks',
  rewards: '/dashboard/rewards',
  squad: '/dashboard/squad',
  settings: '/dashboard/settings',
}

const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

const whenText = (date: Date) =>
  date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** Midnight in India on the given India calendar day (days past the month's end roll over). */
const istMidnight = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day) - IST_OFFSET_MS)
const endOfIstDay = (year: number, month: number, day: number) => new Date(istMidnight(year, month, day + 1).getTime() - 1)

function reply(text: string, extra: Partial<AssistantReply> = {}): AssistantReply {
  return { text, events: [], links: [], suggestions: [], ...extra }
}

/** A chat helper that answers questions about Encore from live events, the user's own data and the app's rules. */
export class AssistantService {
  private readonly sources: AssistantSources
  private readonly now: () => Date

  constructor({ sources, now = () => new Date() }: AssistantServiceDependencies) {
    this.sources = sources
    this.now = now
  }

  async reply(viewer: Actor, message: string): Promise<AssistantReply> {
    const text = message.toLowerCase().replace(/[’`]/g, "'").trim()
    const has = (pattern: RegExp) => pattern.test(text)

    if (has(/^(hi|hii+|hello|hey|yo|namaste|hola|help|start|menu)\b/) && text.split(/\s+/).length <= 3) return this.greeting()
    if (has(/\b(discounts?|promo|coupons?|offers?|deals?|vouchers?)\b|\bcodes?\b(?<!pass ?codes?)/)) return this.promo()
    if (has(/\b(how many|max|maximum|limit)\b.*\btickets?\b|\bhow (do|can|to) i? ?book\b|\bbook(ing)? (a )?tickets?\b/)) return this.bookingRules()
    if (has(/\b(cancel|cancell?ation|refund)\b/)) return this.cancelling()
    if (has(/\b(my|mine|i have|i booked)\b.*\b(tickets?|bookings?|passes|pass|orders?)\b|\bupcoming (tickets?|bookings?)\b/)) return this.myTickets(viewer)
    if (has(/\b(split|squad|share the (bill|cost)|bill)\b/)) return this.splitting()
    if (has(/\b(tiers?|points?|rewards?|level|loyalty|platinum|gold|silver|bronze)\b/)) return this.rewards(viewer)
    if (has(/\b(draw|raffle|contests?|perks?|win|giveaway)\b/)) return this.contests()
    if (has(/\b(add|create|host|list|organi[sz]e) (an? |my )?(own )?event\b/)) return this.addingEvents()
    if (has(/\b(save|saved|bookmark|wishlist)\b/)) return this.saving()
    if (has(/\b(dark|light) (mode|theme)\b|\b(theme|appearance)\b/)) return this.appearance()
    if (has(/\b(password|passkey|security|secure|log ?in|sign ?in)\b/)) return this.security()
    if (has(/\b(notifications?|bell|alerts?|reminders?)\b/)) return this.notifications()
    if (has(/\b(location|my city|change city|nearby|near me)\b/)) return this.location()

    const events = await this.eventSearch(viewer, text)
    if (events) return events

    return reply("I'm not sure about that one yet. I can find events, show your tickets, and explain offers, rewards and squad bills.", {
      suggestions: SUGGESTIONS,
    })
  }

  private greeting(): AssistantReply {
    return reply(
      "Hi! I'm the Encore assistant. Ask me to find events (by city, category, date or price), show your tickets, or explain offers, rewards and squad bills.",
      { suggestions: SUGGESTIONS },
    )
  }

  private promo(): AssistantReply {
    const codes = Object.entries(PROMO_CODES).map(([code, percent]) => `${code} for ${percent}% off`)
    return reply(
      `Use ${codes.join(', ')} when you book: type it in the promo box before you confirm. Higher reward tiers also unlock their own discounts.`,
      { links: [{ label: 'Find events', to: PATHS.discover }], suggestions: ['What tier am I?', 'Concerts this weekend'] },
    )
  }

  private bookingRules(): AssistantReply {
    return reply(
      `Open an event and pick Book. You can book 1 to ${MAX_TICKETS_PER_BOOKING} tickets at a time, add a promo code, and you get a pass code (ENC-…) to show at the door. Sold-out and already-started events can't be booked.`,
      { links: [{ label: 'Find events', to: PATHS.discover }], suggestions: ['Any discount codes?', 'Show my tickets'] },
    )
  }

  private cancelling(): AssistantReply {
    return reply(
      'Go to Tickets and choose Cancel on the booking. You can cancel any time before the event starts, and the seats go back on sale straight away.',
      { links: [{ label: 'Open tickets', to: PATHS.tickets }], suggestions: ['Show my tickets'] },
    )
  }

  private async myTickets(viewer: Actor): Promise<AssistantReply> {
    const now = this.now()
    const upcoming = (await this.sources.myBookings(viewer))
      .filter((booking) => booking.status === 'confirmed' && booking.event.startsAt > now)
      .sort((a, b) => a.event.startsAt.getTime() - b.event.startsAt.getTime())
    const links = [{ label: 'Open tickets', to: PATHS.tickets }]

    if (upcoming.length === 0) {
      return reply("You have no upcoming tickets. Want me to find something? Try 'concerts this weekend'.", {
        links: [{ label: 'Find events', to: PATHS.discover }],
        suggestions: ['Concerts this weekend', "What's on today?"],
      })
    }
    const lines = upcoming.map(
      ({ event, tickets, passCode }) =>
        `• ${event.name}, ${whenText(event.startsAt)} at ${event.venue.name}, ${event.venue.city}: ${tickets} ticket${tickets === 1 ? '' : 's'}, pass ${passCode}`,
    )
    const count = upcoming.length === 1 ? '1 upcoming booking' : `${upcoming.length} upcoming bookings`
    return reply(`You have ${count}:\n${lines.join('\n')}`, { links, suggestions: ['How do I cancel?', 'How do I split the bill?'] })
  }

  private splitting(): AssistantReply {
    return reply(
      'Open Squad booking and choose Ask to split on an event. Pick how many people (2 to 10) and add a note. Others can join your split, and everyone sees their share. You get a notification when someone joins and when the split is full.',
      { links: [{ label: 'Open Squad bill', to: PATHS.squad }], suggestions: ['Show my tickets'] },
    )
  }

  private async rewards(viewer: Actor): Promise<AssistantReply> {
    const { points, tier, perk, nextTier } = await this.sources.rewards(viewer.id)
    let text = `You're ${tier} with ${points} points. Your perk: ${perk}. You earn 1 point for every ₹10 you spend on tickets.`
    if (nextTier) {
      const nextPerk = TIERS.find((t) => t.name === nextTier.name)?.perk
      text += ` ${nextTier.pointsToGo} more points gets you ${nextTier.name}${nextPerk ? ` (${nextPerk.toLowerCase()})` : ''}.`
    } else {
      text += " That's the top tier."
    }
    return reply(text, { links: [{ label: 'Open rewards', to: PATHS.rewards }], suggestions: ['Any discount codes?'] })
  }

  private contests(): AssistantReply {
    const closes = whenText(nextContestClose(this.now()))
    return reply(
      `There's a weekly draw and a raffle, both closing ${closes}. Enter for free from Win & perks. In the draw, every ticket you book that week adds 5 more entries.`,
      { links: [{ label: 'Open Win & perks', to: PATHS.perks }] },
    )
  }

  private addingEvents(): AssistantReply {
    return reply(
      'Anyone signed in can add an event: go to Discover and choose Add event. Pick a venue, date, price and seats. You can edit it or add seats later, and delete it while nobody has booked.',
      { links: [{ label: 'Open Discover', to: PATHS.discover }] },
    )
  }

  private saving(): AssistantReply {
    return reply('Tap the bookmark on any event card to save it. Everything you saved is under Saved.', {
      links: [{ label: 'Open saved', to: PATHS.saved }],
    })
  }

  private appearance(): AssistantReply {
    return reply('Switch between dark, light or your system theme in Settings, under Appearance.', {
      links: [{ label: 'Open settings', to: PATHS.settings }],
    })
  }

  private security(): AssistantReply {
    return reply(
      'In Settings, under Security, you can set or change your password and add a passkey to log in with your fingerprint or face. You can also log in with Google.',
      { links: [{ label: 'Open settings', to: PATHS.settings }] },
    )
  }

  private notifications(): AssistantReply {
    return reply(
      "The bell at the top shows your notifications: booking confirmations, cancellations, squad split updates and a reminder 24 hours before each event you've booked.",
    )
  }

  private location(): AssistantReply {
    return reply(
      'Pick your city from the city chip at the top, or set it in Settings under Location (you can also use your current location). Events and nearby venues follow that city.',
      { links: [{ label: 'Open settings', to: PATHS.settings }] },
    )
  }

  /** Answers with matching events when the message mentions a category, city, date or price; otherwise null. */
  private async eventSearch(viewer: Actor, text: string): Promise<AssistantReply | null> {
    const filters: EventSearch = {}
    const category = CATEGORY_WORDS.find(([, pattern]) => pattern.test(text))?.[0]
    if (category) filters.category = category

    const city = await this.findCity(text)
    if (city) filters.city = city

    const range = this.dateRange(text)
    if (range) Object.assign(filters, range.window)

    const price = /\b(?:under|below|less than|upto|up to|within|max|cheaper than)\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*)/.exec(text)
    if (price) filters.maxPrice = Number(price[1].replace(/,/g, ''))
    else if (/\b(cheap|budget|affordable)\b/.test(text)) filters.maxPrice = 1000

    const askedForEvents = /\b(events?|shows?|what'?s on|happening|things to do|plans?|going on)\b/.test(text)
    if (!askedForEvents && Object.keys(filters).length === 0) return null

    const found = await this.sources.searchEvents(viewer, filters)
    const what = category ? CATEGORY_PLURAL[category] : 'events'
    const where = city ? ` in ${city}` : ''
    const when = range ? ` ${range.label}` : ''
    const cost = filters.maxPrice !== undefined ? ` under ${rupees(filters.maxPrice)}` : ''
    const links = [{ label: 'Browse all events', to: PATHS.discover }]

    if (found.length === 0) {
      return reply(`No ${what}${where}${when}${cost} right now. Try another day, city or category.`, {
        links,
        suggestions: ['Events this weekend', 'Comedy shows', 'Concerts in Mumbai'],
      })
    }
    const shown = found.slice(0, MAX_EVENTS_SHOWN)
    const heading = `${what.charAt(0).toUpperCase()}${what.slice(1)}${where}${when}${cost}`
    const count = found.length > shown.length ? `the next ${shown.length} of ${found.length}` : `${found.length} found`
    return reply(`${heading} (${count}):`, {
      events: shown.map((event) => ({
        id: event.id,
        name: event.name,
        category: event.category,
        startsAt: event.startsAt,
        price: event.price,
        venue: event.venue.name,
        city: event.venue.city,
        imageUrl: event.imageUrl,
        soldOut: event.soldOut,
      })),
      links,
      suggestions: ['Any discount codes?', 'How do I split the bill?'],
    })
  }

  private async findCity(text: string): Promise<string | undefined> {
    let searchable = text
    for (const [alias, name] of Object.entries(CITY_ALIASES)) searchable = searchable.replace(new RegExp(`\\b${alias}\\b`, 'g'), name)
    const cities = await this.sources.cities()
    return cities.find((city) => new RegExp(`\\b${city.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(searchable))?.name
  }

  /** Today, tonight, tomorrow, this weekend or this week, in India time. */
  private dateRange(text: string): { window: { from: Date; to: Date }; label: string } | null {
    const now = this.now()
    const india = new Date(now.getTime() + IST_OFFSET_MS)
    const [y, m, d, weekday] = [india.getUTCFullYear(), india.getUTCMonth(), india.getUTCDate(), india.getUTCDay()]

    if (/\b(today|tonight)\b/.test(text)) return { window: { from: now, to: endOfIstDay(y, m, d) }, label: 'today' }
    if (/\btomorrow\b/.test(text)) return { window: { from: istMidnight(y, m, d + 1), to: endOfIstDay(y, m, d + 1) }, label: 'tomorrow' }
    if (/\bweekend\b/.test(text)) {
      const label = 'this weekend'
      if (weekday === 6) return { window: { from: now, to: endOfIstDay(y, m, d + 1) }, label }
      if (weekday === 0) return { window: { from: now, to: endOfIstDay(y, m, d) }, label }
      const saturday = d + (6 - weekday)
      return { window: { from: istMidnight(y, m, saturday), to: endOfIstDay(y, m, saturday + 1) }, label }
    }
    if (/\bthis week\b/.test(text)) return { window: { from: now, to: endOfIstDay(y, m, d + ((7 - weekday) % 7)) }, label: 'this week' }
    return null
  }
}

