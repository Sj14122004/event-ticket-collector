# Encore: event ticket booking

Encore is a full-stack event ticket booking app, built test-first for the Incubyte TDD kata. People
sign up, browse upcoming concerts, conferences, sports, theatre and club nights in their city,
search and filter them, book tickets, and cancel bookings before the event starts. Admins add,
edit and delete events and add seats.

**Live app:** https://event-ticket-collector.onrender.com (free hosting: the first request after a
quiet spell can take up to a minute while the server wakes up).

- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [How it is built](#how-it-is-built)
- [API](#api)
- [Run it locally](#run-it-locally)
- [Tests and test report](#tests-and-test-report)
- [Deploying](#deploying)
- [My AI Usage](#my-ai-usage)

## What it does

**Everyone with an account**

- Sign up and log in with email and password. Google sign-in, an emailed magic link and passkeys
  are also available.
- See every upcoming event, soonest first, or only those in a chosen city.
- Search by name or venue and filter by category, date range, price range and city.
- Book any number of tickets, from 1 up to the seats left. The Book button is turned off for events
  that are sold out or have already started.
- See their bookings under **Tickets** (My Bookings), each with a pass code, and cancel any booking
  whose event has not started yet. The seats go back on sale.
- Extras: dance clubs with bookable club nights, saved events, notifications, rewards, a
  squad bill-split, booking analytics, a light and dark theme, and a rule-based chat assistant.

**Admins** (accounts listed in `ADMIN_EMAILS`)

- Add events, edit any event's details, delete events and add seats, from buttons that only admins
  see. The API refuses these actions (403) for everyone else.

**Business rules, each covered by tests**

| Rule | How it is enforced |
| --- | --- |
| Event codes are unique | A unique index on `events.code` (case-insensitive). Adding or updating to a taken code answers `409 EVENT_CODE_TAKEN`. |
| Tickets are a whole number from 1 to the seats available | Request validation (`400` with the field named), then, inside a transaction, the event row is locked (`SELECT ... FOR UPDATE`) and the seats checked before they are taken (`409 SOLD_OUT`). Seats never change on a refused request, and many people booking at once can't oversell. |
| Past events can't be booked | The event row is locked and its start time checked in the same transaction as the booking. |
| Every booking is stored in full | User, event, tickets, total price (the price on the day of booking × tickets), booked-at time and status (`confirmed` or `cancelled`). Later price changes don't touch old bookings. |
| Only the booker can cancel, before the event starts, once | Someone else's booking answers `404` (it isn't shown to them at all). Cancelling returns the seats in the same transaction; a second cancel or a started event is refused. |

## Screenshots

| | |
| --- | --- |
| ![Home page](docs/screenshots/01-home.png) Home page | ![Sign up](docs/screenshots/02-sign-up.png) Sign up |
| ![Discover, as an admin](docs/screenshots/03-discover-admin.png) Upcoming events, search and category filters (admin view) | ![Book dialog](docs/screenshots/04-book-dialog.png) Choosing tickets, with a promo code |
| ![My bookings](docs/screenshots/05-my-bookings.png) My bookings (Tickets), with Cancel | ![Add an event](docs/screenshots/06-add-event-admin.png) Admin: add an event |
| ![Add seats](docs/screenshots/07-add-seats-admin.png) Admin: add seats | ![Clubs](docs/screenshots/08-clubs.png) Clubs and their club nights |
| ![Chat assistant](docs/screenshots/09-assistant.png) The chat assistant | ![Phone](docs/screenshots/10-phone-discover.png) On a phone |

## How it is built

| Part | Technology |
| --- | --- |
| Frontend | React 19 single-page app, TypeScript, Tailwind CSS 4, React Router, Vite |
| Backend | Node 24, Express 5, TypeScript, zod for input validation |
| Database | PostgreSQL 17 through `pg`, with versioned SQL migrations that run on start |
| Auth | JWT in an HttpOnly, SameSite session cookie; scrypt password hashes |
| Tests | Jest 30 (with SWC), Supertest, and a real PostgreSQL database |
| Optional services | Stripe Checkout (card payments and refunds), Gmail SMTP (emails), Google sign-in, Cloudflare Turnstile (bot check) |

**Backend layout.** Each feature is a module in `backend/src/modules/` with the same parts:

- routes: HTTP only, validating input with zod;
- a service: business rules, with no SQL and no HTTP;
- repository interfaces, with PostgreSQL implementations.

`container.ts` is the one place that wires real implementations together (the composition root).
Services depend on interfaces, so tests swap in in-memory stores or fakes for Google, Stripe and
email.

Errors are typed (`NotFoundError`, `ForbiddenError`, `EventCodeTakenError`, ...) and turned into a
consistent JSON shape, `{ "error": { "code", "message", "fields" } }`, in one place.

**Security.** Every route needs a session, except sign-in, the health check and Stripe's webhook (which is checked by its signature).

- Writes are rate-limited, and logins get a bot check after repeated failures.
- Only the owner can see or change their bookings, notifications and splits.
- Secrets stay on the server.

## API

All routes are under `/api` and, apart from sign-in, need the session cookie that login sets.
Requests and responses are JSON.

| Method and path | Who | What it does |
| --- | --- | --- |
| `POST /api/auth/register` | anyone | Create an account and sign in. |
| `POST /api/auth/login` | anyone | Sign in with email and password. |
| `GET /api/events` | signed in | Upcoming events, soonest first; `?city=` narrows to one city. |
| `GET /api/events/search` | signed in | Filters: `q` (name or venue), `venue`, `category`, `city`, `from`, `to`, `minPrice`, `maxPrice`. |
| `POST /api/events` | admin | Add an event: `code` (optional), `name`, `category`, `venueId`, `startsAt`, `price`, `seats`. |
| `PUT /api/events/:id` | admin | Change any of an event's details. |
| `DELETE /api/events/:id` | admin | Delete an event (refused while it has confirmed bookings). |
| `POST /api/events/:id/book` | signed in | Book tickets: `{ "tickets": 2 }`. |
| `POST /api/events/:id/add-seats` | admin | Add seats: `{ "seats": 50 }`. |
| `GET /api/bookings/me` | signed in | My bookings (confirmed and cancelled), by event date. |
| `POST /api/bookings/:id/cancel` | the booker | Cancel a booking before the event starts. |

**With Stripe switched on** (`STRIPE_SECRET_KEY` set), paid tickets go through
`POST /api/events/:id/checkout`, which holds the seats and returns a Stripe payment page. In that
mode `POST /api/events/:id/book` still books free events but answers `402 PAYMENT_REQUIRED` for
paid ones. Without a Stripe key, which is the default, `book` works exactly as described above.

Other routes serve the extras: venues, cities, clubs, saved events, notifications, rewards,
analytics, settings, bill splits, passkeys and the assistant.

## Run it locally

### With one command (Docker)

You need nothing installed: the command installs Docker if it's missing, downloads Encore, builds
it and opens **http://localhost:8080**.

**Windows** (PowerShell):

```powershell
irm https://raw.githubusercontent.com/Sj14122004/event-ticket-collector/main/install.ps1 | iex
```

**macOS / Linux**:

```bash
curl -fsSL https://raw.githubusercontent.com/Sj14122004/event-ticket-collector/main/install.sh | bash
```

The first run takes a few minutes. Some things only you can do:

- **Windows:** a brand-new Docker Desktop install needs a restart (for WSL 2). Restart, open
  Docker Desktop once to accept its terms, then run the same command again.
- **macOS:** Docker is installed with Homebrew. Without Homebrew, install Docker Desktop yourself
  first.
- **Linux:** installing Docker asks for your sudo password.

Already cloned the repo? Run `docker compose up -d --build` in it, then open
http://localhost:8080.

| Task | Command |
| --- | --- |
| Stop (data is kept) | `docker compose down` |
| Start again | `docker compose up -d` |
| Update after pulling changes | `docker compose up -d --build` |
| See the API's logs | `docker compose logs -f backend` |
| Wipe all data and start fresh | `docker compose down -v` |

The stack has three services:

- `frontend`: nginx serving the built React app on port 8080, forwarding `/api` to the backend.
- `backend`: the compiled API, run as a non-root user. It isn't published to the host.
- `db`: PostgreSQL 17, with its data kept in the `db-data` volume.

Settings are optional: copy `.env.docker.example` to `.env` next to `docker-compose.yml` to change
the port, passwords or keys. With no `JWT_SECRET` set, the API makes a random one on first start
and keeps it in the `secrets` volume.

### Backend and frontend separately (for development)

Needs Node 24 and PostgreSQL 17 running locally.

**Backend** (http://localhost:4000):

```bash
cd backend
cp .env.example .env        # then set DB_PASSWORD, JWT_SECRET (32+ characters) and ADMIN_EMAILS
npm install
npm run dev                 # creates the database, runs migrations (tables and sample events) and starts the API
```

**Frontend** (http://localhost:5173, forwards `/api` to the backend):

```bash
cd frontend
npm install
npm run dev
```

### Becoming an admin

Put your email in `ADMIN_EMAILS` in `backend/.env` (comma-separated for several), restart the
backend, then sign up or log in with that email. An **Admin** badge appears under your name, along
with **Add an event** in Discover and **Edit**, **Add seats** and **Delete** on every event.

### Optional settings

Everything works without these. Each one is explained in
[backend/.env.example](backend/.env.example):

- **Google sign-in:** `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- **Real bot check:** `TURNSTILE_SECRET_KEY`. Without it, a placeholder checkbox is shown.
- **Real emails:** `SMTP_USER` and `SMTP_PASS`. Without them, emails are printed to the API's log.
- **Card payments:** `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.
- **Passkeys:** `RP_ID` and `RP_ORIGIN`, needed for production only. See [docs/passkeys.md](docs/passkeys.md).

## Tests and test report

The backend was built test-first. The commit history shows each feature as a failing-test
commit, marked `(red)`, followed by the commit that makes it pass.

```bash
cd backend
npm test                 # everything: unit, API and PostgreSQL tests
npm run test:unit        # fast unit tests only
npm run test:coverage    # with a coverage report
```

The tests use a real PostgreSQL database (`DB_TEST_NAME`, created automatically). Each test worker
gets its own schema, so they run in parallel without clashing.

| Kind | Where | What it covers |
| --- | --- | --- |
| Unit | `tests/unit` | Services with in-memory stores: sign-up, login lockout and bot check, tokens, magic links, Google, passkeys, config, Stripe gateway, email, assistant. |
| API | `tests/api` | HTTP behaviour through Supertest: status codes, cookies, validation errors. |
| Database | `tests/db` | Every route and repository against PostgreSQL: events, bookings (including many booking at once), payments, clubs, settings, notifications, splits, insights. |

**Latest run** (14 December 2026): **411 tests in 39 suites, all passing**, in 52 seconds.

| Coverage | Statements | Branches | Functions | Lines |
| --- | --- | --- | --- | --- |
| Backend (`src/`) | 93.7% | 82.7% | 95.2% | 96.8% |

The full per-file report is in [docs/test-report.md](docs/test-report.md).

## Deploying

On Render, one Blueprint (`render.yaml`) sets up the database, API and web app together:
see [docs/deploy-render.md](docs/deploy-render.md). Set `ADMIN_EMAILS` on the API service to choose
the admins.

## My AI Usage

### Tools I used

- **Claude Code** (Anthropic), in its VS Code extension, using the Claude Opus 5.5 model. It was
  my main tool for the whole project.
- Within Claude Code, its skills for test-driven development and frontend design, and a headless
  Chrome it drove to check pages and take screenshots.

Every commit made with AI help ends with a `Co-Authored-By: Claude Opus 5.5` line. The full,
unedited chat history is in [prompts/](prompts/).

### How I used them

- **Planning.** I saved the kata brief and asked Claude to keep to it. I made the product
  decisions myself and had it build those, for example:
  - a 7-day session after sign-up;
  - admins chosen by email;
  - Stripe Checkout for payments;
  - Gmail for emails;
  - Discover as the first page after login;
  - clubs as a separate page.
- **Test-first backend.** For each feature, Claude wrote the failing tests first. I watched them
  fail and committed them as `(red)`, then it wrote the code to make them pass. When I changed a
  rule, the tests changed first, for example making events admin-only and showing only cities that
  have upcoming events.
- **Frontend.** Claude built the React screens from my descriptions and screenshots. It then
  checked them in a real browser on desktop and phone sizes, for example light-theme contrast and
  the Book, Edit and Add seats dialogs.
- **Debugging.** I pasted console errors, terminal output and screenshots from the live site.
  Examples of what it found:
  - broken SVG paths that showed up as NaN;
  - a stuck Vite process;
  - missing Google keys on Render;
  - a backend that had not reloaded its `.env`.
- **Deployment and docs.** It wrote the Docker setup, the Render Blueprint, the install scripts
  and the setup guides, and walked me through the Stripe, Google and Render dashboards.

### Reflection

AI made me much faster at the parts that are mostly typing: boilerplate, test setups, migrations,
Docker and deployment files. That left more of my time for deciding what the app should do and
checking that it did it.

Working test-first with an AI turned out to be a good fit. The failing test is a precise,
checkable request, and watching it fail first showed me the AI was testing the right thing rather
than confirming its own code.

It still needed supervision:

- It sometimes added more than I asked for, so I kept asking for the exact piece only.
- A few changes looked right in the code but only failed in the browser or on Render, so I
  learned to ask for a real browser check.
- I also shared secrets in the chat by accident more than once. It warned me each time, and I've
  learned to keep keys out of prompts.

Overall I treat it like a fast pair programmer: I own the decisions and the review, and it does
the typing and the legwork.
