import { InvalidWebhookError, type CheckoutRequest, type CheckoutStatus, type PaymentGateway, type WebhookOutcome } from '../../src/modules/payments/paymentGateway'

/**
 * Stands in for Stripe: records each checkout, lets a test decide what Stripe would say about it,
 * and reads webhooks as plain JSON signed with the word "valid".
 */
export class FakePaymentGateway implements PaymentGateway {
  readonly checkouts: (CheckoutRequest & { sessionId: string })[] = []
  readonly expired: string[] = []
  readonly refunded: string[] = []
  readonly statuses = new Map<string, CheckoutStatus>()

  async createCheckout(request: CheckoutRequest) {
    const sessionId = `cs_test_${this.checkouts.length + 1}`
    this.checkouts.push({ ...request, sessionId })
    return { sessionId, url: `https://checkout.stripe.test/${sessionId}` }
  }

  async checkoutStatus(sessionId: string): Promise<CheckoutStatus> {
    return this.statuses.get(sessionId) ?? 'open'
  }

  async expireCheckout(sessionId: string): Promise<void> {
    this.expired.push(sessionId)
  }

  async refund(sessionId: string): Promise<void> {
    this.refunded.push(sessionId)
  }

  readWebhook(rawBody: Buffer, signature: string): WebhookOutcome | null {
    if (signature !== 'valid') throw new InvalidWebhookError()
    const event = JSON.parse(rawBody.toString('utf8')) as { kind?: 'paid' | 'expired'; bookingId?: string }
    return event.kind && event.bookingId ? { kind: event.kind, bookingId: event.bookingId } : null
  }

  get lastCheckout() {
    const last = this.checkouts.at(-1)
    if (!last) throw new Error('No checkout was started')
    return last
  }
}
