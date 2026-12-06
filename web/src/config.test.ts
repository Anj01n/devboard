import { afterEach, describe, expect, it, vi } from 'vitest';

// config.ts reads import.meta.env at import time, so each case imports it fresh.
async function loadConfig(env: { VITE_API_URL?: string; VITE_SOCKET_URL?: string }) {
  vi.resetModules();
  vi.stubEnv('VITE_API_URL', env.VITE_API_URL ?? '');
  vi.stubEnv('VITE_SOCKET_URL', env.VITE_SOCKET_URL ?? '');
  return import('./config');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('config', () => {
  it('dev: one absolute URL serves both HTTP and the socket', async () => {
    const config = await loadConfig({ VITE_API_URL: 'http://localhost:4000/' });

    expect(config.API_URL).toBe('http://localhost:4000');
    expect(config.SOCKET_URL).toBe('http://localhost:4000');
    expect(config.configError).toBeNull();
  });

  it('production: HTTP is same-origin through the proxy, the socket goes to the backend', async () => {
    const config = await loadConfig({
      VITE_API_URL: '/',
      VITE_SOCKET_URL: 'https://devboard-api.onrender.com',
    });

    expect(config.API_URL).toBe('');
    expect(config.SOCKET_URL).toBe('https://devboard-api.onrender.com');
    expect(config.configError).toBeNull();
  });

  it('refuses to start when the API URL is relative and no socket URL is given', async () => {
    const config = await loadConfig({ VITE_API_URL: '/' });

    expect(config.configError).toMatch(/VITE_SOCKET_URL/);
  });

  it('refuses to start without an API URL', async () => {
    const config = await loadConfig({});

    expect(config.configError).toMatch(/VITE_API_URL/);
  });
});
