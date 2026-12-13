import type { EncoreEvent } from '../../services/api'

/** Replaces (or removes, when `now` is null) one event in a list. */
export const replaceEvent = (events: EncoreEvent[], event: EncoreEvent, now: EncoreEvent | null) =>
  now ? events.map((e) => (e.id === event.id ? now : e)) : events.filter((e) => e.id !== event.id)
