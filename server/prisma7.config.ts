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
    url: process.env['DATABASE_URL'],
  },
});
