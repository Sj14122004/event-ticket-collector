import request from 'supertest'
import { loadConfig } from '../../src/config/env'
import { buildApplication } from '../../src/container'
import { RecordingEmailSender } from '../support/inMemoryAuthStores'
import { inDays, venueIn } from '../support/eventFixtures'
import { FakePaymentGateway } from '../support/fakePaymentGateway'
import { cookiePairFrom } from '../support/testApp'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

const SOME_ID = '00000000-0000-4000-8000-000000000000'
const APP_URL = 'https://encore.example'

describe('paying for tickets with Stripe Checkout', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>
  let payments: FakePaymentGateway
  let emails: RecordingEmailSender
  let priya: string
  let ravi: string
  let eventId: string

  const signUp = async (name: string, email: string) =>
    cookiePairFrom(await api.post('/api/auth/register').send({ name, email, password: 'Encore@123' }).expect(201))
  const seatsLeft = async (id = eventId) => (await api.get(`/api/events/${id}`).set('Cookie', priya).expect(200)).body.event.seatsAvailable
  const myBookings = async (cookie: string) => (await api.get('/api/bookings/me').set('Cookie', cookie).expect(200)).body.bookings
  const webhook = (body: object, signature = 'valid') =>
    api.post('/api/payments/webhook').set('Stripe-Signature', signature).set('Content-Type', 'application/json').send(JSON.stringify(body))
  const startCheckout = (cookie: string, body: object = { tickets: 2, promoCode: 'FLASH20' }, id = eventId) =>
    api.post(`/api/events/${id}/checkout`).set('Cookie', cookie).send(body)

  beforeAll(async () => {
    db = await createTestDatabase()
  })
  beforeEach(async () => {
    await db.reset()
    payments = new FakePaymentGateway()
    emails = new RecordingEmailSender()
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', ADMIN_EMAILS: 'priya@example.com', TURNSTILE_SECRET_KEY: '', APP_URL, CORS_ORIGIN: APP_URL })
    api = request(buildApplication({ config, pool: db.pool, emails, payments }))
    priya = await signUp('Priya Kumar', 'priya@example.com')
    ravi = await signUp('Ravi Shah', 'ravi@example.com')
    const created = await api
      .post('/api/events')
      .set('Cookie', priya)
      .send({ name: 'Neon Tides Live', category: 'concert', venueId: await venueIn(db.pool, 'Mumbai'), startsAt: inDays(5).toISOString(), price: 500, seats: 4 })
      .expect(201)
    eventId = created.body.event.id
  })
  afterAll(() => db.close())

  it.each([
    ['post', `/api/events/${SOME_ID}/checkout`],
    ['get', '/api/payments/config'],
    ['post', `/api/bookings/${SOME_ID}/payment/sync`],
    ['post', `/api/bookings/${SOME_ID}/payment/abandon`],
  ] as const)('%s %s answers 401 without a session', async (method, path) => {
    await api[method](path).expect(401)
  })

  it('tells the app that payments are on', async () => {
    const res = await api.get('/api/payments/config').set('Cookie', ravi).expect(200)
    expect(res.body).toEqual({ payments: { enabled: true } })
  })

  it('refuses to book without paying while payments are on', async () => {
    const res = await api.post(`/api/events/${eventId}/book`).set('Cookie', ravi).send({ tickets: 1 }).expect(402)
    expect(res.body.error.code).toBe('PAYMENT_REQUIRED')
    expect(await seatsLeft()).toBe(4)
  })

  it('holds the seats and sends the buyer to Stripe for the discounted total', async () => {
    const res = await startCheckout(ravi).expect(201)

    expect(res.body.checkoutUrl).toBe('https://checkout.stripe.test/cs_test_1')
    const checkout = payments.lastCheckout
    expect(checkout).toMatchObject({
      bookingId: res.body.bookingId,
      amountPaise: 80_000,
      currency: 'inr',
      description: '2 tickets for Neon Tides Live (FLASH20, 20% off)',
      customerEmail: 'ravi@example.com',
      successUrl: `${APP_URL}/dashboard/tickets?paid=${res.body.bookingId}`,
      cancelUrl: `${APP_URL}/dashboard/discover?unpaid=${res.body.bookingId}`,
    })
    expect(checkout.expiresAt.getTime() - Date.now()).toBeGreaterThanOrEqual(30 * 60 * 1000)
    expect(await seatsLeft()).toBe(2)
    expect(await myBookings(ravi)).toEqual([])
  })

  it('rejects a bad promo code, too many tickets and a sold-out event before going to Stripe', async () => {
    expect((await startCheckout(ravi, { tickets: 1, promoCode: 'NOPE' }).expect(400)).body.error.fields.promoCode).toBeDefined()
    expect((await startCheckout(ravi, { tickets: 11 }).expect(400)).body.error.fields.tickets).toBeDefined()
    expect((await startCheckout(ravi, { tickets: 5 }).expect(409)).body.error.code).toBe('SOLD_OUT')
    await startCheckout(ravi, { tickets: 1 }, SOME_ID).expect(404)
    expect(payments.checkouts).toEqual([])
  })

  it('confirms the booking when Stripe reports the payment, once, and notifies the buyer', async () => {
    const { bookingId } = (await startCheckout(ravi).expect(201)).body

    await webhook({ kind: 'paid', bookingId }).expect(200)
    await webhook({ kind: 'paid', bookingId }).expect(200)

    const [booking] = await myBookings(ravi)
    expect(booking).toMatchObject({ id: bookingId, status: 'confirmed', tickets: 2, totalPrice: 800, promoCode: 'FLASH20' })
    expect(await seatsLeft()).toBe(2)
    const inbox = (await api.get('/api/notifications').set('Cookie', ravi).expect(200)).body.notifications
    expect(inbox.filter((n: { kind: string }) => n.kind === 'booking_confirmed')).toHaveLength(1)
  })

  it('gives the seats back when the checkout expires', async () => {
    const { bookingId } = (await startCheckout(ravi).expect(201)).body
    await webhook({ kind: 'expired', bookingId }).expect(200)

    expect(await seatsLeft()).toBe(4)
    expect(await myBookings(ravi)).toEqual([])
    // A late "paid" for an expired hold can't confirm it.
    await webhook({ kind: 'paid', bookingId }).expect(200)
    expect(await myBookings(ravi)).toEqual([])
  })

  it('refuses webhooks without a valid Stripe signature', async () => {
    const { bookingId } = (await startCheckout(ravi).expect(201)).body
    const res = await webhook({ kind: 'paid', bookingId }, 'forged').expect(400)
    expect(res.body.error.code).toBe('INVALID_WEBHOOK')
    expect(await myBookings(ravi)).toEqual([])
  })

  it('confirms a paid booking when the buyer lands back on Encore, even before the webhook', async () => {
    const { bookingId } = (await startCheckout(ravi).expect(201)).body
    payments.statuses.set(payments.lastCheckout.sessionId, 'paid')

    const res = await api.post(`/api/bookings/${bookingId}/payment/sync`).set('Cookie', ravi).expect(200)
    expect(res.body.booking).toMatchObject({ id: bookingId, status: 'confirmed' })
  })

  it('reports a booking still awaiting payment as pending', async () => {
    const { bookingId } = (await startCheckout(ravi).expect(201)).body
    const res = await api.post(`/api/bookings/${bookingId}/payment/sync`).set('Cookie', ravi).expect(200)
    expect(res.body.booking.status).toBe('pending')
  })

  it("doesn't let anyone else check or drop someone's payment", async () => {
    const { bookingId } = (await startCheckout(ravi).expect(201)).body
    await api.post(`/api/bookings/${bookingId}/payment/sync`).set('Cookie', priya).expect(404)
    await api.post(`/api/bookings/${bookingId}/payment/abandon`).set('Cookie', priya).expect(404)
    expect(await seatsLeft()).toBe(2)
  })

  it('gives the seats back straight away when the buyer leaves Stripe without paying', async () => {
    const { bookingId } = (await startCheckout(ravi).expect(201)).body
    await api.post(`/api/bookings/${bookingId}/payment/abandon`).set('Cookie', ravi).expect(204)

    expect(payments.expired).toEqual([payments.lastCheckout.sessionId])
    expect(await seatsLeft()).toBe(4)
  })

  it('releases holds that ran out when the next person checks out', async () => {
    await startCheckout(ravi, { tickets: 4 }).expect(201)
    await db.pool.query(`UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE status = 'pending'`)

    await startCheckout(priya, { tickets: 4 }).expect(201)
    expect(await seatsLeft()).toBe(0)
  })

  it("can't cancel a booking that hasn't been paid", async () => {
    const { bookingId } = (await startCheckout(ravi).expect(201)).body
    await api.post(`/api/bookings/${bookingId}/cancel`).set('Cookie', ravi).expect(404)
  })

  it('refunds a paid booking when it is cancelled, and tells the buyer by email and in the app', async () => {
    const { bookingId } = (await startCheckout(ravi).expect(201)).body
    await webhook({ kind: 'paid', bookingId }).expect(200)
    emails.outbox.length = 0

    const res = await api.post(`/api/bookings/${bookingId}/cancel`).set('Cookie', ravi).expect(200)

    expect(res.body.refund).toEqual({ amount: 800, withinDays: 7 })
    expect(payments.refunded).toEqual([payments.lastCheckout.sessionId])
    expect(emails.outbox).toHaveLength(1)
    const [mail] = emails.outbox
    expect(mail.to).toBe('ravi@example.com')
    expect(mail.subject).toBe('Your booking for Neon Tides Live is cancelled')
    expect(mail.text).toContain('Hi Ravi')
    expect(mail.text).toContain('Your refund of ₹800 will reach your original payment method within 7 days.')
    const inbox = (await api.get('/api/notifications').set('Cookie', ravi).expect(200)).body.notifications
    expect(inbox.find((n: { kind: string }) => n.kind === 'booking_cancelled').body).toContain('refund of ₹800 will reach your original payment method within 7 days')
  })

  it('confirms free tickets without Stripe', async () => {
    const free = await api
      .post('/api/events')
      .set('Cookie', priya)
      .send({ name: 'Open Mic', category: 'comedy', venueId: await venueIn(db.pool, 'Mumbai'), startsAt: inDays(3).toISOString(), price: 0, seats: 10 })
      .expect(201)

    const res = await startCheckout(ravi, { tickets: 2 }, free.body.event.id).expect(201)
    expect(res.body.checkoutUrl).toBeUndefined()
    expect(res.body.booking).toMatchObject({ status: 'confirmed', totalPrice: 0 })
    expect(payments.checkouts).toEqual([])
  })
})

describe('without Stripe configured', () => {
  let db: TestDatabase
  let api: ReturnType<typeof request>
  let ravi: string

  beforeAll(async () => {
    db = await createTestDatabase()
  })
  beforeEach(async () => {
    await db.reset()
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', ADMIN_EMAILS: 'ravi@example.com', TURNSTILE_SECRET_KEY: '', STRIPE_SECRET_KEY: '' })
    api = request(buildApplication({ config, pool: db.pool, emails: new RecordingEmailSender() }))
    ravi = cookiePairFrom(await api.post('/api/auth/register').send({ name: 'Ravi Shah', email: 'ravi@example.com', password: 'Encore@123' }).expect(201))
  })
  afterAll(() => db.close())

  it('tells the app that payments are off, so it books directly', async () => {
    const res = await api.get('/api/payments/config').set('Cookie', ravi).expect(200)
    expect(res.body).toEqual({ payments: { enabled: false } })
  })

  it('emails a cancellation without promising a refund when nothing was paid', async () => {
    const emails = new RecordingEmailSender()
    const config = loadConfig({ ...process.env, NODE_ENV: 'test', TURNSTILE_SECRET_KEY: '', STRIPE_SECRET_KEY: '' })
    api = request(buildApplication({ config, pool: db.pool, emails }))
    const created = await api
      .post('/api/events')
      .set('Cookie', ravi)
      .send({ name: 'Neon Tides Live', category: 'concert', venueId: await venueIn(db.pool, 'Mumbai'), startsAt: inDays(5).toISOString(), price: 500, seats: 4 })
      .expect(201)
    const booked = await api.post(`/api/events/${created.body.event.id}/book`).set('Cookie', ravi).send({ tickets: 1 }).expect(201)

    const res = await api.post(`/api/bookings/${booked.body.booking.id}/cancel`).set('Cookie', ravi).expect(200)

    expect(res.body.refund).toBeNull()
    expect(emails.outbox.map((mail) => mail.subject)).toEqual(['Your booking for Neon Tides Live is cancelled'])
    expect(emails.outbox[0].text).not.toMatch(/refund/i)
  })

  it('has no checkout', async () => {
    const res = await api.post(`/api/events/${SOME_ID}/checkout`).set('Cookie', ravi).send({ tickets: 1 }).expect(503)
    expect(res.body.error.code).toBe('PAYMENTS_OFF')
  })
})
