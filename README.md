# DevBoard

[![CI](https://github.com/Anj01n/devboard/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Anj01n/devboard/actions/workflows/ci.yml)

A real-time collaborative Kanban board: boards, columns and cards with drag and drop,
live sync between everyone on a board, members and roles, and per-board analytics.

**Live demo:** https://YOUR-APP.vercel.app

> Runs on free tiers. After 15 minutes without traffic the API sleeps, and the first
> request takes about a minute while it wakes up. You stay signed in during the wait.

![Board view](docs/screenshots/board.png)

![Analytics view](docs/screenshots/analytics.png)

## Features

- **Accounts.** Register and sign in. Short-lived JWT access tokens and rotating refresh
  tokens in an httpOnly cookie. A reused refresh token is treated as theft and revokes
  every session of that user.
- **Boards, columns, cards.** Full CRUD. Drag and drop for cards and columns, with the
  order stored in the database, so it survives a reload.
- **Real-time.** Everyone on a board sees changes as they happen, over Socket.IO with one
  room per board. Joining a room checks board membership, like the REST API does.
- **Members and roles.** The owner invites people by email and can remove them. A removed
  member loses access immediately, including their open socket.
- **Analytics.** Cards per column, created and completed per day, most active members.
  Computed with SQL aggregation over an activity log that is written in the same
  transaction as each change.

## Tech stack

|              |                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------- |
| **Backend**  | Node.js 22, Express 5, TypeScript (strict), Prisma 7, PostgreSQL 16, Socket.IO, Zod, JWT + bcrypt |
| **Frontend** | React 19, TypeScript, Vite, TanStack Query, dnd-kit, React Router                                 |
| **Testing**  | Jest + Supertest (API integration tests on a real database), Vitest (client)                      |
| **Infra**    | Docker Compose, GitHub Actions, Render (API), Vercel (frontend), Neon (Postgres)                  |

## Architecture

```mermaid
flowchart LR
  B[Browser] -- "app + /api/*, same origin" --> V[Vercel<br/>static files + /api rewrite]
  V -- "/api/* proxied" --> R[Render<br/>Express + Socket.IO]
  B -- "WebSocket, direct" --> R
  R -- "pooled connection" --> N[(Neon<br/>PostgreSQL)]
```

- **HTTP goes through Vercel's proxy**, so the API is on the frontend's own origin and the
  refresh cookie is first-party (`SameSite=Lax`). A cross-site cookie would need
  `SameSite=None`, which Safari and tracking-protection modes block.
- **The WebSocket goes straight to Render**, because the proxy does not carry upgrades.
  It needs no cookie: the access token travels in the handshake.
- **The backend is organized by feature**: `auth`, `boards`, `columns`, `cards`,
  `members`, `analytics`, `activity`. Each has `routes → controller → service`:
  controllers handle HTTP, services hold the business logic and the Prisma queries.

```
server/src/
  modules/<feature>/   routes, controller, service, Zod schema, access guard
  realtime/            Socket.IO server, typed event contract
  middleware/          auth guard, validation, error handler, rate limit
  config/env.ts        environment validated with Zod at startup
web/src/
  api/                 fetch client (single-flight token refresh) and per-resource calls
  pages/               auth, board list, board view, analytics
  lib/                 socket client, access-token storage, query client
```

## Running locally

Requirements: Node.js 22 and Docker.

```bash
# 1. Environment: one .env at the repo root for Postgres and the API
cp .env.example .env

# 2. Postgres 16 in Docker, published on localhost:5433
docker compose up -d

# 3. API on http://localhost:4000
cd server
npm ci
npm run db:deploy        # applies the committed migrations
npm run dev

# 4. Web app on http://localhost:5173 (second terminal)
cd web
npm ci
npm run dev
```

Open http://localhost:5173 and register. Run the app in two browser windows (one of them
private) with two accounts to see real-time sync.

<details>
<summary>Without Docker</summary>

Prisma's local server runs Postgres (PGlite) without virtualization:

```bash
cd server
npx prisma dev --db-port 51214 --shadow-db-port 51215
```

Point `DATABASE_URL` in `.env` at the URL it prints, add `SHADOW_DATABASE_URL`, and set
`DATABASE_POOL_SIZE=1`: it serves every connection through one session.
</details>

## Testing

```bash
# API: integration tests against a separate database (tables are truncated per test)
docker compose exec postgres createdb -U devboard devboard_test
cp .env.test.example .env.test   # set DATABASE_URL to .../devboard_test on localhost:5433
cd server && npm test

# Web
cd web && npm test
```

| Suite                            | What it pins down                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `server/tests/auth.test.ts`      | refresh-token rotation and reuse detection, hashed tokens at rest, no user enumeration (responses and timing) |
| `server/tests/access.test.ts`    | IDOR through the URL and through the request body on every route, 404 instead of 403 for foreign objects      |
| `server/tests/ordering.test.ts`  | dense `0..n-1` positions after every operation, plus a seeded model-based test of random moves                |
| `server/tests/realtime.test.ts`  | socket handshake auth, room membership checks, broadcasts, eviction on member removal                         |
| `server/tests/members.test.ts`   | inviting, listing and removing members, invite rate limit                                                     |
| `server/tests/analytics.test.ts` | activity log written with each change, aggregation results                                                    |
| `web/src/api/client.test.ts`     | many parallel 401s cause exactly one refresh, cross-tab Web Lock, network errors keep the session             |

The test helpers refuse to truncate anything if the test `DATABASE_URL` matches the dev one.

Manual API testing: [`postman/DevBoard.postman_collection.json`](postman/DevBoard.postman_collection.json)
runs end to end with **Collection → Run** (or `npx newman run ...`), including a folder that
tries to reach another user's board.

## CI/CD

[`.github/workflows/ci.yml`](.github/workflows/ci.yml):

- **Every pull request and push:** install, lint, format check, typecheck, tests and build,
  for the server and the web app in parallel. Server tests run against a Postgres service
  container.
- **Push to `main`, after both jobs pass:** deploy the API to Render pinned to the tested
  commit, wait until `/health` reports that commit (migrations run on start), deploy the
  frontend to Vercel, and smoke-test the `/api` proxy.

The API goes out before the frontend that depends on it. Step-by-step setup and the
production checks are in [docs/DEPLOY.md](docs/DEPLOY.md).

## Inspecting data

```bash
cd server
npm run db:inspect   # read-only summary: accounts, open sessions, boards
npm run db:studio    # Prisma Studio
```

There is no "who is online" table: access tokens are stateless. A live row in
`refresh_tokens` (not revoked, not expired) is the closest thing to an open session.
