import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// One .env at the repo root; scripts run from server/. In containers there is none.
dotenv.config({ path: path.resolve(process.cwd(), '../.env'), quiet: true });

// Validated once at startup: a bad config stops the process instead of failing a request later.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  // Prisma 7's pg adapter ignores `connection_limit` in the URL; the pool is sized here.
  DATABASE_POOL_SIZE: z.coerce.number().int().positive().default(10),

  JWT_ACCESS_SECRET: z.string().min(32, 'use at least 32 chars'),
  JWT_REFRESH_SECRET: z.string().min(32, 'use at least 32 chars'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('7d'),

  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),

  // Production only: the built frontend, served from the API's origin (see the Dockerfile).
  WEB_DIST_DIR: z.string().optional(),
  // Baked into the image at build time; /health reports it, so you can see which commit is live.
  GIT_COMMIT: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;

export type Env = z.infer<typeof envSchema>;
