/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],

  // Transpile only — see tests/tsconfig.jest.json for why it differs from the
  // config `npm run typecheck` uses. Type errors are caught there, not here.
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tests/tsconfig.jest.json' }],
  },
  // The generated Prisma client imports its siblings as "./x.js" (ESM style);
  // on disk they are .ts files. Strip the extension so Jest resolves them.
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },

  // Order matters: load .env.test BEFORE any application module reads config.
  setupFiles: ['<rootDir>/tests/setup/load-env.ts'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup/after-env.ts'],
  // Brings the test database schema up to date once per run.
  globalSetup: '<rootDir>/tests/setup/global-setup.ts',

  /**
   * One worker: every test file shares one database and truncates it before
   * each case. Parallel files would wipe each other's data mid-test. Per-worker
   * databases would lift this, but at ~a dozen files the run is fast enough
   * that the added machinery is not worth it yet.
   */
  maxWorkers: 1,

  // bcrypt at cost 12 is deliberately slow (~250ms per hash); auth-heavy tests
  // need more than Jest's 5s default.
  testTimeout: 30_000,
};
