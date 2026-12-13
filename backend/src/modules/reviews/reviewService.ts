import { NotFoundError } from '../../shared/errors'
import type { Actor } from '../events/eventTypes'

/** What is being reviewed: an event or a club (by the club's venue id). */
export interface ReviewTarget {
  kind: 'event' | 'club'
  id: string
}

export interface Review {
  id: string
  author: string
  /** 1 to 5 stars. */
  rating: number
  comment: string
  createdAt: Date
  /** Written by the viewer. */
  mine: boolean
}

export interface ReviewSummary {
  /** Mean rating to one decimal, or null with no reviews. */
  average: number | null
  count: number
  /** Newest first. */
  reviews: Review[]
}

export interface ReviewInput {
  rating: number
  comment: string
}

export interface ReviewRepository {
  targetExists(target: ReviewTarget): Promise<boolean>
  list(target: ReviewTarget, viewerId: string): Promise<Review[]>
  /** Adds the user's review, or replaces the one they already wrote. */
  upsert(target: ReviewTarget, userId: string, input: ReviewInput): Promise<Review>
}

/** Star ratings with comments on events and clubs. Anyone signed in can rate; one review each. */
export class ReviewService {
  private readonly reviews: ReviewRepository

  constructor(deps: { reviews: ReviewRepository }) {
    this.reviews = deps.reviews
  }

  async list(viewer: Actor, target: ReviewTarget): Promise<ReviewSummary> {
    await this.requireTarget(target)
    const reviews = await this.reviews.list(target, viewer.id)
    const total = reviews.reduce((sum, review) => sum + review.rating, 0)
    const average = reviews.length ? Math.round((total / reviews.length) * 10) / 10 : null
    return { average, count: reviews.length, reviews }
  }

  async write(viewer: Actor, target: ReviewTarget, input: ReviewInput): Promise<Review> {
    await this.requireTarget(target)
    return this.reviews.upsert(target, viewer.id, input)
  }

  private async requireTarget(target: ReviewTarget): Promise<void> {
    if (!(await this.reviews.targetExists(target))) {
      throw new NotFoundError(target.kind === 'event' ? 'That event doesn’t exist.' : 'That club doesn’t exist.')
    }
  }
}
