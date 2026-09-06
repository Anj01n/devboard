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

## Architecture

The backend is organized by **feature module** (auth, boards, columns, cards, members).
Each module follows: `routes` (HTTP) → `controller` (request/response) → `service`
(business logic + database). Controllers stay thin; logic lives in services.

_Architecture diagram to be added._

## Status

🚧 In active development.
