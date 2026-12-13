# Deploying Encore on Render

`render.yaml` creates three things on Render:

| Resource | What it is |
| --- | --- |
| `encore-db` | PostgreSQL (free plan) |
| `encore-api-sj14` | The API: a Docker web service built from `backend/Dockerfile`. It runs migrations, including the sample venues and events, on start. |
| `encore-web-sj14` | The React app, as a static site. It forwards `/api/*` to the API. |

## Before you start: get Turnstile keys

Production refuses to run with the placeholder "I am not a robot" box.

1. In the Cloudflare dashboard, go to Turnstile and add a widget.
2. Add `encore-web-sj14.onrender.com` as its hostname.
3. Keep the **site key** and the **secret key** for the next section.

## Deploy

1. In the Render dashboard, go to **New > Blueprint** and pick this GitHub repository.
2. When Render asks for values, enter:
   - `TURNSTILE_SECRET_KEY` (the API): the Turnstile secret key.
   - `VITE_TURNSTILE_SITE_KEY` (the web app): the Turnstile site key.
   - Google sign-in (optional): `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the API, and the same client id as `VITE_GOOGLE_CLIENT_ID` on the web app. Leave all three blank to turn it off.
   - Email (optional): `SMTP_USER` (your Gmail address) and `SMTP_PASS` (a Gmail app password) on the API, so magic links and password resets are really emailed. Left blank, the links only appear in the API's logs.
   - Admins: `ADMIN_EMAILS` on the API, the comma-separated emails of the accounts that may add, edit and delete events and add seats. They become admins the next time they sign in.
   - Payments (optional): `STRIPE_SECRET_KEY` (sk_test_… or sk_live_…) on the API turns on Stripe Checkout. For the webhook, add an endpoint in Stripe (Developers > Webhooks) at `https://<your API>/api/payments/webhook` with the events `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed`, then set its signing secret as `STRIPE_WEBHOOK_SECRET`. Cancelling a paid booking refunds it in Stripe.
3. Apply. The first deploy takes a few minutes.
4. Open https://encore-web-sj14.onrender.com.

## If Render picked different addresses

Service names are first come, first served. If either service's address isn't the one above:

1. On the API, set `FRONTEND_URL` to the web app's real address.
2. In `render.yaml`, change the `/api/*` rewrite destination to the API's real address.
3. Push, and redeploy both.

`FRONTEND_URL` also sets the API's CORS origin, the links in emails, and the passkey domain
(`RP_ID`). Passkeys saved under one address stop working if the address changes.

## Deploying the web app as a Docker service instead

If you made the web app a **Web Service** from `frontend/Dockerfile` rather than a static site:

1. On the web app service, set `API_UPSTREAM` to the API's address, e.g.
   `https://encore-api-sj14.onrender.com` (no trailing slash). Without it, the container stops
   with a message saying so.
2. Optionally, set `VITE_TURNSTILE_SITE_KEY` and `VITE_GOOGLE_CLIENT_ID` as **build** arguments.
3. On the API, set `FRONTEND_URL` to the web app's address.

nginx in that image forwards `/api` to `API_UPSTREAM`, so cookies work the same way as with the
static site's rewrite.

## Google sign-in

In Google Cloud Console, add the web app's address (e.g. `https://encore-web-sj14.onrender.com`) as an
**authorised JavaScript origin** on your OAuth client.

## Free plan notes

- **Slow first request:** the API sleeps after 15 idle minutes, so the next request takes about a minute.
- **Database expiry:** Render's free PostgreSQL expires after 30 days. Upgrade it to keep your data.
- **Emails:** the API prints them to its log (Render > `encore-api-sj14` > Logs), since no mail
  service is configured. Magic links and password resets can be copied from there.

## The site you made by hand

If you already created a static site by hand, delete it once the Blueprint's `encore-web-sj14` is
live. Otherwise you'll have two copies.
