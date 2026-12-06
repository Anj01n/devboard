import path from 'node:path';
import dotenv from 'dotenv';
import { defineConfig } from 'prisma/config';

// Prisma 7 does NOT load .env automatically — we do it here, explicitly.
// The whole monorepo shares ONE .env at the repo root, so DATABASE_URL is
// defined in a single place for both docker-compose and the API.
// The Prisma CLI is always run from server/, so cwd is server/.
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // The CLI (migrations) needs a direct connection: migrate takes an advisory
    // lock, which a transaction-mode pooler such as Neon's does not keep. The
    // app itself connects through DATABASE_URL, which may be the pooled one.
    url: process.env['DIRECT_URL'] ?? process.env['DATABASE_URL'],
    // `migrate dev` replays every migration on a throwaway "shadow" database to
    // detect drift. Against a normal Postgres it creates one itself; the local
    // `prisma dev` server does not allow that, so it hands us a second URL.
    // Undefined when unset — which is exactly what we want under Docker.
    shadowDatabaseUrl: process.env['SHADOW_DATABASE_URL'],
  },
});
