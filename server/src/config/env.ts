import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

/**
 * One .env for the whole monorepo, at the repo root.
 * npm scripts run with cwd = server/, so the file is one level up.
 * In Docker there is no .env file — variables come from the container
 * environment and dotenv simply finds nothing, which is fine.
 */
dotenv.config({ path: path.resolve(process.cwd(), '../.env'), quiet: true });

/**
 * Validate the environment ONCE, at startup, instead of sprinkling
 * `process.env.FOO!` (typed `string | undefined`) all over the codebase.
 * If a variable is missing or malformed the process refuses to start —
 * a config error surfaces immediately, not on the first request at 3am.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  JWT_ACCESS_SECRET: z.string().min(32, 'use at least 32 chars'),
  JWT_REFRESH_SECRET: z.string().min(32, 'use at least 32 chars'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('7d'),

  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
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

/** Inferred type of the validated config — `env.PORT` is a real `number`. */
export type Env = z.infer<typeof envSchema>;
