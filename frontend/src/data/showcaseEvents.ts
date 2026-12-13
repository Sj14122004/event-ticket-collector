/** Sample events shown in the auth page's orbit. Images live in /public/images/events. */
export interface ShowcaseEvent {
  id: string
  title: string
  category: string
  image: string
}

const image = (name: string) => `/images/events/${name}.webp`

export const showcaseEvents: ShowcaseEvent[] = [
  { id: 'neon-tides-live', title: 'Neon Tides Live', category: 'Concert', image: image('concert') },
  { id: 'midnight-brass-jazz-night', title: 'Midnight Brass Jazz Night', category: 'Concert', image: image('concert') },
  { id: 'wildflower-folk-festival', title: 'Wildflower Folk Festival', category: 'Festival', image: image('music-festivals') },
  { id: 'devsummit-2027', title: 'DevSummit 2027', category: 'Conference', image: image('conferences') },
  { id: 'futurehealth-forum', title: 'FutureHealth Forum', category: 'Conference', image: image('conferences') },
  { id: 'green-planet-climate-expo', title: 'Green Planet Climate Expo', category: 'Exhibition', image: image('art-exhibitions-and-museums') },
  { id: 'city-derby-final', title: 'City Derby Final', category: 'Sports', image: image('sports') },
  { id: 'hoops-championship', title: 'Hoops Championship', category: 'Sports', image: image('esports') },
  { id: 'coastal-marathon', title: 'Coastal Marathon', category: 'Sports', image: image('sports') },
  { id: 'the-glass-orchard', title: 'The Glass Orchard', category: 'Theatre', image: image('theatre') },
  { id: 'laughter-and-lament', title: 'Laughter and Lament', category: 'Comedy', image: image('standup') },
  { id: 'the-silver-swan-ballet', title: 'The Silver Swan Ballet', category: 'Theatre', image: image('theatre') },
]

export const findShowcaseEvent = (id: string | null) =>
  id ? showcaseEvents.find((event) => event.id === id) ?? null : null
