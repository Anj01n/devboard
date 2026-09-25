# DevBoard

A collaborative, real-time Kanban task board — built to demonstrate fullstack development
with a typed API, relational data, authentication, live updates, and containerized deployment.

## Features

- **Authentication** — JWT (access + refresh), hashed passwords, protected routes
- **Boards / Columns / Cards** — full CRUD with drag-and-drop ordering
- **Real-time collaboration** — changes sync live across users via WebSockets
- **Membership & roles** — invite members to a board (owner / member)
- **Analytics** — per-board stats via SQL aggregation

## Tech Stack

**Backend:** Node.js, Express, TypeScript, PostgreSQL, Prisma, Socket.io, Zod, JWT
**Frontend:** React, TypeScript, Vite, TanStack Query, dnd-kit, React Router
**Infra:** Docker Compose, Jest, ESLint, Prettier

## Getting Started

```bash
# 1. Copy env template and fill in values
cp .env.example .env

# 2. Start Postgres (and the app) via Docker
docker compose up -d

# 3. Backend
cd server
npm install
npx prisma migrate dev
npm run dev

# 4. Frontend (in another terminal)
cd web
npm install
npm run dev
```

## Looking at the data

```bash
cd server
npm run db:inspect   # accounts, open sessions, boards — read-only summary
npm run db:studio    # Prisma Studio, a table browser in the browser
```

There is no "who is online" table: access tokens are stateless, so the server
keeps no session list. A live row in `refresh_tokens` (not revoked, not expired)
is the closest thing to an open session, and that is what `db:inspect` reports.

> **Studio needs a real Postgres.** Against the local `prisma dev` server its
> introspection fails with SQL state 26000 — that server is PGlite behind a
> wire-protocol shim and does not support the named prepared statements Studio
> uses. `db:inspect` goes through the app's own Prisma client and works on both.

## Testing

### Automated (Jest)

Integration tests drive the real Express app in-process (supertest) against a
**separate** test database — every test starts by truncating all tables.

```bash
cp .env.test.example .env.test      # points at the test database, never the dev one
cd server
npm test
```

| File | What it pins down |
|---|---|
| `tests/auth.test.ts` | refresh-token rotation and reuse detection, SHA-256 at rest, user-enumeration defence (deterministic + timing) |
| `tests/access.test.ts` | IDOR through the URL on every single-resource route, IDOR through the request body, 404-vs-403 (a foreign object is indistinguishable from a missing one) |
| `tests/ordering.test.ts` | dense `0..n-1` positions after every operation, plus a seeded model-based test of 60 random moves |

The helpers refuse to truncate if the test `DATABASE_URL` equals the one in `.env`.

Frontend unit tests (Vitest) cover the API client's token refresh — the part
where a bug is invisible in normal use and fatal when it hits:

```bash
cd web
npm test
```

They pin that many parallel 401s produce exactly **one** refresh (single-flight),
that a late 401 does not refresh again, that a network failure does not end the
session, and that the refresh runs under a Web Lock shared across tabs.

> The dev server runs on port **5173** with `strictPort` — it refuses to start if
> the port is taken rather than moving to another one, because the API's CORS
> allow-list names exactly that origin.

> **Building the frontend:** `VITE_*` values are baked into the bundle at build
> time, so the deploy environment must define `VITE_API_URL`. `.env.development`
> applies to `npm run dev` only. Without it the app renders "DevBoard cannot
> start" instead of pointing requests at a wrong host. To build and preview
> locally against the dev API: `npm run build:local && npm run preview`.

> One test — two concurrent refreshes of the same token — needs a database where
> two connections are two sessions. It is skipped automatically, with a notice,
> on the local `prisma dev` server (which funnels all connections into one
> PGlite session) and runs on a real Postgres.

### Manual (Postman)

Import [`postman/DevBoard.postman_collection.json`](postman/DevBoard.postman_collection.json).
It covers every endpoint in an order that runs end to end, captures ids into
variables, and carries tests on each request — so **Collection → Run** doubles as
a live demo. Folder 5 is a security walkthrough: a second user trying to reach
another user's board through the URL and through the request body.

Headless, from the repo root, with the API running:

```bash
npx newman run postman/DevBoard.postman_collection.json
```

## Architecture

The backend is organized by **feature module** (auth, boards, columns, cards, members).
Each module follows: `routes` (HTTP) → `controller` (request/response) → `service`
(business logic + database). Controllers stay thin; logic lives in services.

_Architecture diagram to be added._

## Status

🚧 In active development.
