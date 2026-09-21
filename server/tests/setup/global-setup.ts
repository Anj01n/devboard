import { execSync } from 'node:child_process';
import path from 'node:path';
import { Client } from 'pg';
import { assertSafeTestDatabase, loadTestEnv } from './test-env';

/**
 * Can this database run two transactions at the same time?
 *
 * A real Postgres gives every connection its own backend process, so two
 * connections report two different pg_backend_pid() values. The local
 * `prisma dev` server is built on PGlite (single-user Postgres in WASM): it
 * funnels every connection into ONE session — both report the same pid — and
 * serialises them, so a second connection simply waits while the first holds a
 * transaction open. Row-lock races are impossible to exercise on it, and
 * attempting one produces protocol errors from interleaved sessions.
 *
 * Raw `pg` rather than Prisma: two separate clients guarantee two separate
 * connections, which is exactly what is being asked about.
 */
async function supportsRealConcurrency(connectionString: string): Promise<boolean> {
  const clients = [new Client({ connectionString }), new Client({ connectionString })];
  try {
    await Promise.all(clients.map((c) => c.connect()));
    const pids = await Promise.all(
      clients.map(async (c) => {
        const result = await c.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
        return result.rows[0]?.pid;
      }),
    );
    return pids[0] !== pids[1];
  } finally {
    await Promise.all(clients.map((c) => c.end()));
  }
}

/**
 * Runs once per `jest` invocation, before any test file, in its own context
 * (setupFiles do not apply here, hence loading the env again).
 *
 * `migrate deploy`, not `migrate dev`: it only applies the committed migration
 * files and never generates new ones or prompts — the same command production
 * would run. The schema under test is therefore exactly the schema that ships.
 */
export default async function globalSetup(): Promise<void> {
  loadTestEnv();
  assertSafeTestDatabase();

  execSync('npx prisma migrate deploy', {
    cwd: path.resolve(__dirname, '../..'),
    env: process.env,
    stdio: 'pipe',
  });

  const concurrent = await supportsRealConcurrency(process.env['DATABASE_URL']!);
  // Read by tests that need two genuinely parallel transactions. Set on
  // process.env because test files are loaded after this runs and inherit it.
  process.env['TEST_DB_REAL_CONCURRENCY'] = String(concurrent);

  if (!concurrent) {
    console.warn(
      '\n[tests] The test database serialises connections (one shared session) — ' +
        'tests that race two transactions will be SKIPPED. Run against a real ' +
        'Postgres (docker compose) to exercise them.\n',
    );
  }
}
