import { execSync } from 'node:child_process';
import path from 'node:path';
import { Client } from 'pg';
import { assertSafeTestDatabase, loadTestEnv } from './test-env';

/**
 * Real Postgres gives each connection its own backend pid. `prisma dev`
 * (PGlite) funnels every connection into one session, so row-lock races cannot
 * be exercised there. Two raw `pg` clients guarantee two real connections.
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
 * Runs in its own context, so setupFiles do not apply and the env is loaded
 * again. `migrate deploy` applies only committed migrations, like production.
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
  // On process.env because test files start after this and inherit it.
  process.env['TEST_DB_REAL_CONCURRENCY'] = String(concurrent);

  if (!concurrent) {
    console.warn(
      '\n[tests] The test database serialises connections (one shared session) — ' +
        'tests that race two transactions will be SKIPPED. Run against a real ' +
        'Postgres (docker compose) to exercise them.\n',
    );
  }
}
