import Stripe from 'stripe'
import { InvalidWebhookError } from '../../src/modules/payments/paymentGateway'
import { StripePaymentGateway } from '../../src/modules/payments/stripePaymentGateway'

const WEBHOOK_SECRET = 'whsec_test_secret'
const stripe = new Stripe('sk_test_not_used')

/** A webhook body and a real Stripe signature for it, made with Stripe's own test helper. */
function signed(event: object) {
  const payload = JSON.stringify(event)
  return { body: Buffer.from(payload), signature: stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET }) }
}

const session = (overrides: object) => ({ id: 'cs_test_1', object: 'checkout.session', metadata: { bookingId: 'booking-1' }, payment_status: 'paid', ...overrides })

describe('StripePaymentGateway', () => {
  describe('webhooks', () => {
    const gateway = new StripePaymentGateway(stripe, WEBHOOK_SECRET)

    it('reads a completed, paid checkout as paid', () => {
      const { body, signature } = signed({ id: 'evt_1', type: 'checkout.session.completed', data: { object: session({}) } })
      expect(gateway.readWebhook(body, signature)).toEqual({ kind: 'paid', bookingId: 'booking-1' })
    })

    it('waits for a delayed payment method to succeed', () => {
      const pending = signed({ id: 'evt_2', type: 'checkout.session.completed', data: { object: session({ payment_status: 'unpaid' }) } })
      expect(gateway.readWebhook(pending.body, pending.signature)).toBeNull()

      const later = signed({ id: 'evt_3', type: 'checkout.session.async_payment_succeeded', data: { object: session({}) } })
      expect(gateway.readWebhook(later.body, later.signature)).toEqual({ kind: 'paid', bookingId: 'booking-1' })
    })

    it('reads an expired or failed checkout as expired', () => {
      for (const type of ['checkout.session.expired', 'checkout.session.async_payment_failed']) {
        const { body, signature } = signed({ id: 'evt_4', type, data: { object: session({ payment_status: 'unpaid' }) } })
        expect(gateway.readWebhook(body, signature)).toEqual({ kind: 'expired', bookingId: 'booking-1' })
      }
    })

    it('ignores other events', () => {
      const { body, signature } = signed({ id: 'evt_5', type: 'customer.created', data: { object: { id: 'cus_1', object: 'customer' } } })
      expect(gateway.readWebhook(body, signature)).toBeNull()
    })

    it('rejects a body whose signature does not match', () => {
      const { signature } = signed({ id: 'evt_6', type: 'checkout.session.completed', data: { object: session({}) } })
      const tampered = Buffer.from(JSON.stringify({ id: 'evt_6', type: 'checkout.session.completed', data: { object: session({ metadata: { bookingId: 'someone-else' } }) } }))
      expect(() => gateway.readWebhook(tampered, signature)).toThrow(InvalidWebhookError)
      expect(() => gateway.readWebhook(Buffer.from('{}'), '')).toThrow(InvalidWebhookError)
    })

    it('refuses every webhook when no webhook secret is set', () => {
      const withoutSecret = new StripePaymentGateway(stripe, undefined)
      const { body, signature } = signed({ id: 'evt_7', type: 'checkout.session.completed', data: { object: session({}) } })
      expect(() => withoutSecret.readWebhook(body, signature)).toThrow(InvalidWebhookError)
    })
  })

  describe('refunds', () => {
    it("refunds the whole payment behind a checkout", async () => {
      const refunds: unknown[] = []
      const client = {
        checkout: { sessions: { retrieve: async (id: string) => ({ id, payment_intent: 'pi_123' }) } },
        refunds: {
          create: async (params: unknown) => {
            refunds.push(params)
            return { id: 're_1' }
          },
        },
      } as unknown as Stripe
      await new StripePaymentGateway(client, WEBHOOK_SECRET).refund('cs_test_1')
      expect(refunds).toEqual([{ payment_intent: 'pi_123', reason: 'requested_by_customer' }])
    })
  })

  describe('checkout', () => {
    it('asks Stripe for a one-off INR payment page for the booking', async () => {
      const calls: unknown[] = []
      const client = {
        checkout: {
          sessions: {
            create: async (params: unknown) => {
              calls.push(params)
              return { id: 'cs_test_9', url: 'https://checkout.stripe.com/c/pay/cs_test_9' }
            },
          },
        },
      } as unknown as Stripe
      const gateway = new StripePaymentGateway(client, WEBHOOK_SECRET)
      const expiresAt = new Date('2026-12-16T05:00:00Z')

      const result = await gateway.createCheckout({
        bookingId: 'booking-1',
        description: '2 tickets for Neon Tides Live',
        amountPaise: 80_000,
        currency: 'inr',
        customerEmail: 'ravi@example.com',
        successUrl: 'https://encore.example/dashboard/tickets?paid=booking-1',
        cancelUrl: 'https://encore.example/dashboard/discover?unpaid=booking-1',
        expiresAt,
      })

      expect(result).toEqual({ sessionId: 'cs_test_9', url: 'https://checkout.stripe.com/c/pay/cs_test_9' })
      expect(calls).toEqual([
        {
          mode: 'payment',
          line_items: [{ quantity: 1, price_data: { currency: 'inr', unit_amount: 80_000, product_data: { name: '2 tickets for Neon Tides Live' } } }],
          client_reference_id: 'booking-1',
          metadata: { bookingId: 'booking-1' },
          payment_intent_data: { metadata: { bookingId: 'booking-1' } },
          customer_email: 'ravi@example.com',
          success_url: 'https://encore.example/dashboard/tickets?paid=booking-1',
          cancel_url: 'https://encore.example/dashboard/discover?unpaid=booking-1',
          expires_at: Math.floor(expiresAt.getTime() / 1000),
        },
      ])
    })
  })
})
