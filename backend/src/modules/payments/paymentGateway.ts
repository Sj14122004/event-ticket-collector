export { InvalidWebhookError } from '../../shared/errors'

export interface CheckoutRequest {
  bookingId: string
  /** What the buyer sees on the payment page, e.g. "2 tickets for Neon Tides Live". */
  description: string
  /** The whole amount, in the currency's smallest unit (paise). */
  amountPaise: number
  currency: 'inr'
  customerEmail?: string
  successUrl: string
  cancelUrl: string
  /** When the payment page stops accepting payment. */
  expiresAt: Date
}

export type CheckoutStatus = 'open' | 'paid' | 'expired'

export type WebhookOutcome = { kind: 'paid' | 'expired'; bookingId: string }

/** Takes card payments. Stripe in the app; a fake in tests. */
export interface PaymentGateway {
  createCheckout(request: CheckoutRequest): Promise<{ sessionId: string; url: string }>
  checkoutStatus(sessionId: string): Promise<CheckoutStatus>
  /** Gives the whole payment behind a checkout back to the buyer's original payment method. */
  refund(sessionId: string): Promise<void>
  /** Closes the payment page so it can't be paid any more. */
  expireCheckout(sessionId: string): Promise<void>
  /** Checks the signature and reads a webhook; null for events that don't matter. Throws InvalidWebhookError. */
  readWebhook(rawBody: Buffer, signature: string): WebhookOutcome | null
}
