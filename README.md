# Encore: event ticket booking

Browse events, book tickets, split the bill with a squad, earn rewards. React + TypeScript frontend,
Node + Express + TypeScript API, PostgreSQL, built test-first.

## Run it with one command

You need nothing installed: the command installs Docker if it's missing, downloads Encore, builds
it and opens **http://localhost:8080**.

**Windows** (PowerShell):

```powershell
irm https://raw.githubusercontent.com/OWNER/REPO/main/install.ps1 | iex
```

**macOS / Linux**:

```bash
curl -fsSL https://raw.githubusercontent.com/OWNER/REPO/main/install.sh | bash
```

The first run takes a few minutes. Some things only you can do:

- **Windows:** a brand-new Docker Desktop install needs a restart (for WSL 2). Restart, open
  Docker Desktop once to accept its terms, then run the same command again.
- **macOS:** Docker is installed with Homebrew. Without Homebrew, install Docker Desktop yourself
  first.
- **Linux:** installing Docker asks for your sudo password.

### Already cloned the repo?

```bash
docker compose up -d --build
```

Then open http://localhost:8080. The installers do the same when run inside the project folder
(`./install.sh` or `.\install.ps1`).

| Task | Command |
| --- | --- |
| Stop (data is kept) | `docker compose down` |
| Start again | `docker compose up -d` |
| Update after pulling changes | `docker compose up -d --build` |
| See the API's logs | `docker compose logs -f backend` |
| Wipe all data and start fresh | `docker compose down -v` |

## What runs

| Service | Image | Notes |
| --- | --- | --- |
| `frontend` | nginx (unprivileged) serving the built React app | Port 8080. Forwards `/api` to the backend, so the browser sees one origin and the HttpOnly session cookie works without CORS. |
| `backend` | Node 24, compiled TypeScript, production dependencies only | Not published to the host. Runs database migrations (tables plus sample venues and events) on start. Runs as a non-root user. |
| `db` | PostgreSQL 17 | Not published to the host. Data lives in the `db-data` volume. |

## Settings

Nothing needs configuring. To change something, copy `.env.docker.example` to `.env` and edit it:

- the port,
- the database password,
- Google sign-in keys,
- Cloudflare Turnstile keys.

**JWT secret:** with none set, the API generates a random one on first start and keeps it in the
`secrets` volume.

**This setup is for your own machine, over http.** Before putting it on the internet:

- serve it over https,
- set `NODE_ENV=production` with a real domain in `RP_ID`/`RP_ORIGIN`,
- set real Turnstile keys,
- set a strong `DB_PASSWORD` and `JWT_SECRET`.

## Deploying

On Render, one Blueprint (`render.yaml`) sets up the database, API and web app together:
see [docs/deploy-render.md](docs/deploy-render.md).

## Developing without Docker

Needs Node 24 and PostgreSQL 17.

```bash
cd backend && cp .env.example .env   # set DB_PASSWORD and JWT_SECRET
npm install && npm run dev            # http://localhost:4000, migrates on start
npm test                              # unit, API and PostgreSQL tests

cd ../frontend && npm install && npm run dev   # http://localhost:5173
```

More detail: [docs/passkeys.md](docs/passkeys.md).
