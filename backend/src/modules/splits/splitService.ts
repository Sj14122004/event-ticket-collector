import { EventStartedError, ForbiddenError, HostCannotLeaveError, NotFoundError, SplitExistsError, SplitFullError } from '../../shared/errors'
import { eventImage } from '../events/eventService'
import type { Actor } from '../events/eventTypes'
import { silentNotifier, type Notifier } from '../notifications/notifier'
import type { SplitRecord, SplitRepository } from './splitTypes'

export interface SplitView {
  id: string
  seats: number
  note: string
  createdAt: Date
  host: { firstName: string }
  members: { firstName: string }[]
  seatsLeft: number
  full: boolean
  /** Every seat in the split at the event's price. */
  totalPrice: number
  shareEach: number
  isMine: boolean
  joined: boolean
  event: Omit<SplitRecord['event'], 'imageUrl'> & { imageUrl: string }
}

export interface EventWithSplits {
  event: SplitView['event']
  splits: SplitView[]
}

const NOT_FOUND = 'That split was not found.'

/** Squad bill splits: post one for an event, others join until every seat is taken. */
export class SplitService {
  private readonly splits: SplitRepository
  private readonly notifier: Notifier

  constructor({ splits, notifier }: { splits: SplitRepository; notifier?: Notifier }) {
    this.splits = splits
    this.notifier = notifier ?? silentNotifier
  }

  async create(actor: Actor, { eventId, seats, note }: { eventId: string; seats: number; note?: string }): Promise<SplitView> {
    const outcome = await this.splits.create({ eventId, hostId: actor.id, seats, note: note?.trim() ?? '' })
    if (outcome.kind === 'not-found') throw new NotFoundError('That event was not found.')
    if (outcome.kind === 'started') throw new EventStartedError()
    if (outcome.kind === 'exists') throw new SplitExistsError()
    return this.get(actor, outcome.id)
  }

  /** Events that have open splits, each with its splits. */
  async listOpenByEvent(viewer: Actor): Promise<EventWithSplits[]> {
    const groups = new Map<string, EventWithSplits>()
    for (const record of await this.splits.listOpen()) {
      const view = this.toView(record, viewer)
      const group = groups.get(record.event.id) ?? { event: view.event, splits: [] }
      group.splits.push(view)
      groups.set(record.event.id, group)
    }
    return [...groups.values()]
  }

  async listMine(viewer: Actor): Promise<SplitView[]> {
    return (await this.splits.listForMember(viewer.id)).map((record) => this.toView(record, viewer))
  }

  async join(actor: Actor, id: string): Promise<SplitView> {
    const outcome = await this.splits.join(id, actor.id)
    if (outcome.kind === 'not-found') throw new NotFoundError(NOT_FOUND)
    if (outcome.kind === 'started') throw new EventStartedError()
    if (outcome.kind === 'full') throw new SplitFullError()
    const record = await this.requireRecord(id)
    if (outcome.kind === 'joined') await this.announceJoin(record, actor.id)
    return this.toView(record, actor)
  }

  /** Tells the host who joined, and everyone once every seat is taken. */
  private async announceJoin(record: SplitRecord, joinerId: string) {
    const joiner = record.members.find((member) => member.userId === joinerId)?.firstName ?? 'Someone'
    const seatsLeft = record.seats - record.members.length
    await this.notifier.notify(record.hostId, {
      kind: 'split_joined',
      title: `${joiner} joined your split`,
      body: `${joiner} is in for ${record.event.name}. ${seatsLeft === 0 ? 'Every seat is now taken.' : `${seatsLeft} ${seatsLeft === 1 ? 'seat' : 'seats'} left.`}`,
      link: '/dashboard/squad',
    })
    if (seatsLeft === 0) {
      await this.notifier.notify(
        record.members.map((member) => member.userId),
        {
          kind: 'split_full',
          title: `Your split for ${record.event.name} is full`,
          body: `${record.members.length} people, ₹${record.event.price} each. Time to book.`,
          link: '/dashboard/squad',
        },
      )
    }
  }

  async leave(actor: Actor, id: string): Promise<SplitView> {
    const outcome = await this.splits.leave(id, actor.id)
    if (outcome.kind === 'not-found') throw new NotFoundError(NOT_FOUND)
    if (outcome.kind === 'host') throw new HostCannotLeaveError()
    return this.get(actor, id)
  }

  async close(actor: Actor, id: string): Promise<void> {
    const outcome = await this.splits.close(id, actor.id)
    if (outcome.kind === 'not-found') throw new NotFoundError(NOT_FOUND)
    if (outcome.kind === 'not-host') throw new ForbiddenError('Only the person who started this split can close it.')
  }

  private async get(viewer: Actor, id: string): Promise<SplitView> {
    return this.toView(await this.requireRecord(id), viewer)
  }

  private async requireRecord(id: string): Promise<SplitRecord> {
    const record = await this.splits.find(id)
    if (!record) throw new NotFoundError(NOT_FOUND)
    return record
  }

  private toView(record: SplitRecord, viewer: Actor): SplitView {
    const host = record.members.find((member) => member.userId === record.hostId)
    const seatsLeft = Math.max(0, record.seats - record.members.length)
    return {
      id: record.id,
      seats: record.seats,
      note: record.note,
      createdAt: record.createdAt,
      host: { firstName: host?.firstName ?? '' },
      members: record.members.map(({ firstName }) => ({ firstName })),
      seatsLeft,
      full: seatsLeft === 0,
      totalPrice: Math.round(record.event.price * record.seats * 100) / 100,
      shareEach: record.event.price,
      isMine: record.hostId === viewer.id,
      joined: record.members.some((member) => member.userId === viewer.id),
      event: { ...record.event, imageUrl: eventImage(record.event.category, record.event.imageUrl) },
    }
  }
}
