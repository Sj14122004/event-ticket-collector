import type { EventCategory } from '../events/eventTypes'

/** A split as stored, with every member (ids are kept server-side only). */
export interface SplitRecord {
  id: string
  seats: number
  note: string
  hostId: string
  createdAt: Date
  members: { userId: string; firstName: string }[]
  event: {
    id: string
    code: string
    name: string
    category: EventCategory
    startsAt: Date
    price: number
    imageUrl: string | null
    venue: { name: string; area: string; city: string }
  }
}

export type CreateOutcome = { kind: 'created'; id: string } | { kind: 'not-found' } | { kind: 'started' } | { kind: 'exists' }
export type JoinOutcome = { kind: 'joined' } | { kind: 'already-member' } | { kind: 'not-found' } | { kind: 'started' } | { kind: 'full' }
export type LeaveOutcome = { kind: 'left' } | { kind: 'not-found' } | { kind: 'host' }
export type CloseOutcome = { kind: 'closed' } | { kind: 'not-found' } | { kind: 'not-host' }

export interface SplitRepository {
  create(split: { eventId: string; hostId: string; seats: number; note: string }): Promise<CreateOutcome>
  /** An open (not closed) split, or null. */
  find(id: string): Promise<SplitRecord | null>
  /** Open splits with room left, for events that haven't started, soonest event first. */
  listOpen(): Promise<SplitRecord[]>
  /** Open splits the user hosts or joined, full ones included. */
  listForMember(userId: string): Promise<SplitRecord[]>
  join(id: string, userId: string): Promise<JoinOutcome>
  leave(id: string, userId: string): Promise<LeaveOutcome>
  close(id: string, userId: string): Promise<CloseOutcome>
}
