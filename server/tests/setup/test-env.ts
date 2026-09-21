import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const repoRoot = path.resolve(__dirname, '../../..');
export const TEST_ENV_PATH = path.join(repoRoot, '.env.test');
const DEV_ENV_PATH = path.join(repoRoot, '.env');

/**
 * Loads .env.test into process.env, overriding anything already set.
 *
 * Must run before the app's own config module: that one loads the regular
 * .env WITHOUT override, so whatever is set here wins, and .env can only fill
 * gaps. A missing .env.test is a hard error rather than a silent fallback —
 * falling back would mean running destructive tests against the dev database.
 */
export function loadTestEnv(): void {
  if (!fs.existsSync(TEST_ENV_PATH)) {
    throw new Error(
      `Missing ${TEST_ENV_PATH}. Copy .env.test.example to .env.test — ` +
        'tests need their own database and will not fall back to the dev one.',
    );
  }
  dotenv.config({ path: TEST_ENV_PATH, override: true, quiet: true });
}

/**
 * Second line of defence, checked right before any table is truncated: the
 * test database must not be the dev database, however the environment ended up
 * configured.
 */
export function assertSafeTestDatabase(): void {
  if (process.env['NODE_ENV'] !== 'test') {
    throw new Error(`Refusing to reset the database: NODE_ENV is "${process.env['NODE_ENV']}"`);
  }

  const testUrl = process.env['DATABASE_URL'];
  const devUrl = fs.existsSync(DEV_ENV_PATH)
    ? dotenv.parse(fs.readFileSync(DEV_ENV_PATH))['DATABASE_URL']
    : undefined;

  if (!testUrl) throw new Error('Refusing to reset the database: DATABASE_URL is not set');
  if (devUrl && devUrl === testUrl) {
    throw new Error('Refusing to reset the database: the test DATABASE_URL is the dev one');
  }
}
