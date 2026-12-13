/**
 * Sample content for the dashboard until the events, bookings and rewards APIs exist.
 * Times are relative to now, so the page always shows upcoming events.
 */
const image = (name: string) => `/images/events/${name}.webp`

/** Today (or tomorrow, once it has passed) at the given hour. */
function next(hour: number, minute = 0, daysAhead = 0): Date {
  const date = new Date()
  date.setDate(date.getDate() + daysAhead)
  date.setHours(hour, minute, 0, 0)
  if (date.getTime() <= Date.now()) date.setDate(date.getDate() + 1)
  return date
}

/** The coming Sunday at 20:00: when the weekly ticket draw closes. */
function nextSundayEvening(): Date {
  const date = next(20)
  date.setDate(date.getDate() + ((7 - date.getDay()) % 7))
  return date
}

export interface Pass {
  id: string
  title: string
  venue: string
  seat: string
  startsAt: Date
  doorsOpen: string
  gate: string
  perk?: string
  image: string
}

export const activePasses: Pass[] = [
  {
    id: 'ENC-4821-VIP',
    title: 'Neon Tides Live',
    venue: 'Harbor Dome',
    seat: 'Section 104, VIP Box 4',
    startsAt: next(20, 30),
    doorsOpen: '6:30 PM',
    gate: 'Gate C, VIP lane',
    perk: 'Artist meet & greet',
    image: image('concert'),
  },
  {
    id: 'ENC-5307-GA',
    title: 'Global Esports Finals',
    venue: 'Northgate Arena',
    seat: 'Block F, Row 12, Seat 8',
    startsAt: next(18, 0, 7),
    doorsOpen: '4:30 PM',
    gate: 'Gate A',
    image: image('esports'),
  },
]

export const weeklyDrawClosesAt = nextSundayEvening()

export interface RecommendedEvent {
  id: string
  title: string
  date: Date
  venue: string
  price: number
  perk: string
  image: string
}

export const recommendedEvents: RecommendedEvent[] = [
  { id: 'wildflower', title: 'Wildflower Folk Festival', date: next(16, 0, 9), venue: 'Riverside Fields', price: 75, perk: 'Win ticket chance', image: image('music-festivals') },
  { id: 'derby', title: 'City Derby Final', date: next(19, 45, 12), venue: 'Northgate Arena', price: 55, perk: 'Squad discount', image: image('sports') },
  { id: 'comedy', title: 'Laughter and Lament', date: next(21, 0, 3), venue: 'The Cellar Club', price: 30, perk: '20% off this weekend', image: image('standup') },
  { id: 'expo', title: 'Green Planet Climate Expo', date: next(10, 0, 5), venue: 'Lumen Gallery', price: 25, perk: 'Free audio guide', image: image('art-exhibitions-and-museums') },
  { id: 'ballet', title: 'The Silver Swan Ballet', date: next(19, 30, 6), venue: 'Royal Crescent Theatre', price: 60, perk: 'Early-bird seats', image: image('theatre') },
  { id: 'devsummit', title: 'DevSummit 2027', date: next(9, 0, 20), venue: 'Convention Hall', price: 120, perk: 'Workshop pass', image: image('conferences') },
]

export const squad = {
  event: 'Neon Tides Live',
  friends: [
    { name: 'Aarav', color: 'bg-signal text-white' },
    { name: 'Meera', color: 'bg-ink text-stage' },
    { name: 'Kabir', color: 'bg-signal-deep text-white' },
    { name: 'Zoya', color: 'bg-mute text-stage' },
  ],
}

export const loyalty = { tier: 'Platinum', points: 4850, nextTierAt: 5000, perk: '10% off your next booking', streakDays: 5 }

export const nearbyVenues = [
  { name: 'Harbor Dome', area: 'Waterfront', distanceKm: 1.4 },
  { name: 'The Cellar Club', area: 'Old Town', distanceKm: 1.8 },
  { name: 'Royal Crescent Theatre', area: 'Crescent Row', distanceKm: 2.6 },
]

export const userCity = 'Mumbai'
