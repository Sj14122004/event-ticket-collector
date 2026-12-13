# Passkeys: setup and testing

Passkeys let people log in with a fingerprint, face or screen lock instead of a password. They are
built with WebAuthn using `@simplewebauthn/server` (backend) and `@simplewebauthn/browser`
(frontend).

## How it works

- **Saving a passkey** (`/account`, or the prompt after a Google sign-up)
  1. `POST /api/auth/passkeys/register/options` makes a challenge. The challenge id goes into the
     `encore_webauthn` cookie, which is HttpOnly, SameSite=Strict, scoped to `/api/auth/passkeys`
     and lasts 5 minutes.
  2. The browser creates a key pair on the device.
  3. `POST /api/auth/passkeys/register/verify` checks the challenge, origin, RP ID and user
     verification, then stores the public key in the `passkeys` table.
- **Logging in** ("Passkey" button on `/login`)
  - `login/options` makes the challenge, the browser signs it, and `login/verify` checks it.
  - The verify step checks the signature against the stored public key, plus the challenge,
    origin, RP ID, user handle and signature counter.
  - On success it sets the usual HttpOnly session cookie, remembered for 30 days.
- **Challenges** live in `webauthn_challenges`. Each one is used once (deleted atomically) and
  expires after 5 minutes.
- **Managing passkeys:** `GET /api/auth/passkeys` lists them and `DELETE /api/auth/passkeys/:id`
  removes one. Both need a logged-in user, and each user can only see and remove their own.
- **Sessions:** every login method now uses the HttpOnly `encore_session` cookie, which is
  `Secure` in production. Page scripts never see the token.

The database tables are created by migration `005_create_passkeys`, which runs on server start.

## Localhost

1. **Backend.** `backend/.env` needs nothing new: the defaults are `RP_ID=localhost` and
   `RP_ORIGIN=http://localhost:5173`. Run `cd backend && npm run dev`.
2. **Frontend.** Run `cd frontend && npm install && npm run dev`. Vite proxies `/api` to
   `http://localhost:4000`.
3. **Open `http://localhost:5173`, not `127.0.0.1`.** WebAuthn does not accept IP addresses as an
   RP ID.

### Try it

1. Sign up or log in, then go to Dashboard, then **Account settings**.
2. Click **Add a passkey** and confirm with Windows Hello, Touch ID or your phone. The passkey
   appears in the list, named after the device (for example "Chrome on Windows").
3. Open a private window, go to `/login` and click **Passkey**. You land on the dashboard. The
   account page now shows "Last used".
4. Click **Remove**, then **Remove** again to confirm. That passkey no longer logs in.
5. Sign up with **Google** using a new Google account. The "Save a passkey for faster and more
   secure login?" dialog appears. **Create Passkey** saves one; **Maybe Later** skips it.
   Returning Google users don't see the dialog.

No fingerprint reader? Use Chrome DevTools: open the ⋮ menu, then More tools, then **WebAuthn**,
tick "Enable virtual authenticator environment", and add a `ctap2` / `internal` authenticator
with resident keys and user verification.

### Automated tests

    cd backend
    npm test            # unit, API and PostgreSQL tests (needs the test database)
    npm run typecheck

The service tests use a software authenticator (`tests/support/softwareAuthenticator.ts`) that
makes real P-256 keys and signatures. They cover wrong origin, wrong RP ID, wrong challenge,
reused and expired challenges, a stolen credential id, a wrong user handle, a cloned authenticator
(counter going backwards) and challenges issued to another user.

## Production (Render backend + Vercel frontend)

Passkeys and the session cookie are tied to the domain in the address bar, so the browser should
only ever talk to the **Vercel domain**. Vercel forwards `/api/*` to Render, which makes the
cookies first-party. Leave `VITE_API_URL` blank.

1. **`frontend/vercel.json`.** Put your Render URL in place of `encore-api.onrender.com`:

   ```json
   {
     "rewrites": [
       { "source": "/api/:path*", "destination": "https://encore-api.onrender.com/api/:path*" },
       { "source": "/(.*)", "destination": "/index.html" }
     ]
   }
   ```

   The second rule lets `/dashboard` and `/account` load when opened directly.
2. **Render environment** (backend):

   | Variable | Example |
   |---|---|
   | `NODE_ENV` | `production` |
   | `RP_ID` | `encore.vercel.app` (your exact Vercel domain, no `https://`) |
   | `RP_ORIGIN` | `https://encore.vercel.app` |
   | `RP_NAME` | `Encore` |
   | `CORS_ORIGIN` | `https://encore.vercel.app` |
   | `APP_URL` | `https://encore.vercel.app` |
   | `TRUST_PROXY` | `1` |
   | `TURNSTILE_SECRET_KEY` | your real Turnstile secret |
   | `JWT_SECRET`, `DB_*` | as usual |

   The server refuses to start in production if `RP_ID` is `localhost` or an `RP_ORIGIN` isn't
   `https://`.

   `vercel.app` is a public suffix, so the RP ID must be your full subdomain. Each preview
   deployment URL is a different domain, so passkeys only work on the domain named in `RP_ID`.
   With a custom domain, set `RP_ID=yourdomain.com` and list each origin (for example
   `https://yourdomain.com,https://www.yourdomain.com`).
3. **Google Cloud Console.** Add the Vercel URL as an authorised JavaScript origin.

### Check production

- Run the same steps as on localhost against the Vercel URL.
- If saving or using a passkey fails, the Render log shows why, for example
  `Passkey registration failed: Unexpected registration response origin ...`. That almost always
  means `RP_ID` or `RP_ORIGIN` doesn't match the address in the browser.
- Don't change `RP_ID` once people have saved passkeys: their passkeys only work on that domain.
