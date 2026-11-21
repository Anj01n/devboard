import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { env } from '../config/env';

/**
 * Prisma 7 has no Rust query engine: it compiles queries to SQL and hands them
 * to a plain Node driver through an adapter — here node-postgres (`pg`).
 * That is why the connection string is passed to the ADAPTER, not to the client.
 */
const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

/**
 * One PrismaClient per process. Each instance owns a connection pool, so
 * creating them per request would exhaust Postgres connections fast.
 *
 * The `globalThis` cache exists for dev only: `tsx watch` reloads modules on
 * every save, and without it each reload would leak a new pool.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Lets a UNIQUE index be the source of truth: insert and catch this, instead of
 * a "does it exist?" check that two concurrent requests would both pass.
 */
export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
