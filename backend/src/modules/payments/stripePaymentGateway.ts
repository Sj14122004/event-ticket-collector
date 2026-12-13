import Stripe from 'stripe'
import { InvalidWebhookError, type CheckoutRequest, type CheckoutStatus, type PaymentGateway, type WebhookOutcome } from './paymentGateway'

export interface StripeSettings {
  secretKey: string
  webhookSecret?: string
}

/** Stripe Checkout: Stripe hosts the payment page, so card details never touch Encore. */
export class StripePaymentGateway implements PaymentGateway {
  private readonly stripe: Stripe
  private readonly webhookSecret: string | undefined

  constructor(stripe: Stripe, webhookSecret: string | undefined) {
    this.stripe = stripe
    this.webhookSecret = webhookSecret
  }

  static connect({ secretKey, webhookSecret }: StripeSettings): StripePaymentGateway {
    return new StripePaymentGateway(new Stripe(secretKey, { timeout: 15_000, maxNetworkRetries: 2 }), webhookSecret)
  }

  async createCheckout(request: CheckoutRequest): Promise<{ sessionId: string; url: string }> {
    const session = await this.stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ quantity: 1, price_data: { currency: request.currency, unit_amount: request.amountPaise, product_data: { name: request.description } } }],
      client_reference_id: request.bookingId,
      metadata: { bookingId: request.bookingId },
      payment_intent_data: { metadata: { bookingId: request.bookingId } },
      customer_email: request.customerEmail,
      success_url: request.successUrl,
      cancel_url: request.cancelUrl,
      expires_at: Math.floor(request.expiresAt.getTime() / 1000),
    })
    if (!session.url) throw new Error('Stripe returned a checkout session without a URL')
    return { sessionId: session.id, url: session.url }
  }

  async checkoutStatus(sessionId: string): Promise<CheckoutStatus> {
    const session = await this.stripe.checkout.sessions.retrieve(sessionId)
    if (session.payment_status === 'paid' || session.payment_status === 'no_payment_required') return 'paid'
    return session.status === 'expired' ? 'expired' : 'open'
  }

  async expireCheckout(sessionId: string): Promise<void> {
    const session = await this.stripe.checkout.sessions.retrieve(sessionId)
    if (session.status === 'open') await this.stripe.checkout.sessions.expire(sessionId)
  }

  async refund(sessionId: string): Promise<void> {
    const session = await this.stripe.checkout.sessions.retrieve(sessionId)
    const paymentIntent = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id
    if (!paymentIntent) throw new Error(`Checkout ${sessionId} has no payment to refund`)
    await this.stripe.refunds.create({ payment_intent: paymentIntent, reason: 'requested_by_customer' })
  }

  readWebhook(rawBody: Buffer, signature: string): WebhookOutcome | null {
    if (!this.webhookSecret || !signature) throw new InvalidWebhookError()
    let event: Stripe.Event
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret)
    } catch {
      throw new InvalidWebhookError()
    }

    switch (event.type) {
      case 'checkout.session.completed':
        // Card payments are paid by now; slower methods (bank transfers) finish later with async_payment_succeeded.
        return event.data.object.payment_status === 'unpaid' ? null : outcome('paid', event.data.object)
      case 'checkout.session.async_payment_succeeded':
        return outcome('paid', event.data.object)
      case 'checkout.session.expired':
      case 'checkout.session.async_payment_failed':
        return outcome('expired', event.data.object)
      default:
        return null
    }
  }
}

function outcome(kind: WebhookOutcome['kind'], session: Stripe.Checkout.Session): WebhookOutcome | null {
  const bookingId = session.metadata?.bookingId ?? session.client_reference_id
  return bookingId ? { kind, bookingId } : null
}
