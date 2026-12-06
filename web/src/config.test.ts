import { afterEach, describe, expect, it, vi } from 'vitest';

// config.ts reads import.meta.env at import time, so each case imports it fresh.
async function loadConfig(apiUrl: string) {
  vi.resetModules();
  vi.stubEnv('VITE_API_URL', apiUrl);
  return import('./config');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('config', () => {
  it('dev: an absolute API URL, without the trailing slash', async () => {
    const config = await loadConfig('http://localhost:4000/');

    expect(config.API_URL).toBe('http://localhost:4000');
    expect(config.configError).toBeNull();
  });

  it('production: "/" means same origin, so request paths stay relative', async () => {
    const config = await loadConfig('/');

    expect(config.API_URL).toBe('');
    expect(config.configError).toBeNull();
  });

  it('refuses to start without an API URL', async () => {
    const config = await loadConfig('');

    expect(config.configError).toMatch(/VITE_API_URL/);
  });
});
