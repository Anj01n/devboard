# DevBoard

[![CI](https://github.com/Anj01n/devboard/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Anj01n/devboard/actions/workflows/ci.yml)
[![Deployed on Railway](https://img.shields.io/badge/deployed%20on-Railway-0B0D0E?logo=railway)](https://devboard-production-e765d823.up.railway.app)

A real-time collaborative Kanban board: boards, columns and cards with drag and drop,
live sync between everyone on a board, members and roles, and per-board analytics.

**Live demo:** https://devboard-production-e765d823.up.railway.app

> Hosted on a small plan that sleeps when idle: the first request after a quiet spell
> can take a few seconds longer. You stay signed in.

![Board view](docs/screenshots/board.png)

![Analytics view](docs/screenshots/analytics.png)

## Features

- **Accounts.** Register and sign in. Short-lived JWT access tokens and rotating refresh
  tokens in an httpOnly cookie. A reused refresh token is treated as theft and revokes
  every session of that user.
- **A board to start with.** A new account opens on a "Welcome to DevBoard" board whose
  cards explain the app. They are ordinary rows, created in the same transaction as the user.
- **Boards, columns, cards.** Full CRUD. A new board starts with To do, In progress and Done,
  or empty if you prefer your own stages. Drag and drop for cards and columns, with the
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
| **Infra**    | Docker, Docker Compose, GitHub Actions, Railway (app + PostgreSQL)                                |

## Architecture

```mermaid
flowchart LR
  B[Browser] -- "app, /api/*, WebSocket<br/>one origin" --> A[App service<br/>Express + Socket.IO + built frontend]
  A -- "private network" --> P[(PostgreSQL)]
```

- **One service, one origin.** In production the API serves the built React app too, so
  every request is same-origin: the refresh cookie is first-party (`SameSite=Lax`), the
  socket connects to the page's own host, and CORS never comes into play. A frontend on a
  separate domain would need either a proxy or a `SameSite=None` cookie, which Safari and
  tracking protection block.
- **One image** ([`Dockerfile`](Dockerfile)): the frontend and the API are built in
  separate stages, and the runtime stage holds the compiled server plus the static bundle.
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

| Suite                                | What it pins down                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `server/tests/auth.test.ts`          | refresh-token rotation and reuse detection, hashed tokens at rest, no user enumeration (responses and timing) |
| `server/tests/access.test.ts`        | IDOR through the URL and through the request body on every route, 404 instead of 403 for foreign objects      |
| `server/tests/ordering.test.ts`      | dense `0..n-1` positions after every operation, plus a seeded model-based test of random moves                |
| `server/tests/realtime.test.ts`      | socket handshake auth, room membership checks, broadcasts, eviction on member removal                         |
| `server/tests/members.test.ts`       | inviting, listing and removing members, invite rate limit                                                     |
| `server/tests/analytics.test.ts`     | activity log written with each change, aggregation results                                                    |
| `server/tests/boards.test.ts`        | a new board gets its template columns in the same transaction, or nothing is created                          |
| `server/tests/welcome-board.test.ts` | the example board is created with the account, or neither is                                                  |
| `server/tests/web-app.test.ts`       | the API origin serves the app shell on client-side routes, immutable assets, JSON 404 for unknown API routes  |
| `web/src/theme.test.ts`              | every text colour is at least 4.5:1 (WCAG AA) on every surface of the theme                                   |
| `web/src/api/client.test.ts`         | many parallel 401s cause exactly one refresh, cross-tab Web Lock, network errors keep the session             |

The test helpers refuse to truncate anything if the test `DATABASE_URL` matches the dev one.

Manual API testing: [`postman/DevBoard.postman_collection.json`](postman/DevBoard.postman_collection.json)
runs end to end with **Collection → Run** (or `npx newman run ...`), including a folder that
tries to reach another user's board.

## CI/CD

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every pull request and on
every push to `main`, three jobs in parallel:

- **Server:** lint, format check, typecheck, tests against a Postgres service container,
  build.
- **Web:** lint, format check, typecheck, tests, build.
- **Docker image:** builds the production image, runs the migrations the way the deploy
  does, starts the server and smoke-tests it: `/health`, the app shell on a client-side
  route, a JSON 404 for an unknown API route, and a registration against the database.

CI only checks; it holds no deploy secrets. Railway deploys `main` itself once CI is green
(**Wait for CI**): build the image, apply migrations in a pre-deploy step, switch traffic
once `/health` answers. Step-by-step setup and the production checks are in
[docs/DEPLOY_RAILWAY.md](docs/DEPLOY_RAILWAY.md).

## Inspecting data

```bash
cd server
npm run db:inspect   # read-only summary: accounts, open sessions, boards
npm run db:studio    # Prisma Studio
```

There is no "who is online" table: access tokens are stateless. A live row in
`refresh_tokens` (not revoked, not expired) is the closest thing to an open session.
