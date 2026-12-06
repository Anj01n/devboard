import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app';

// A stand-in for web/dist: the tests are about routing, not the real bundle.
const distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devboard-web-'));
fs.mkdirSync(path.join(distDir, 'assets'));
fs.writeFileSync(path.join(distDir, 'index.html'), '<div id="root"></div>');
fs.writeFileSync(path.join(distDir, 'assets', 'index-abc123.js'), 'console.log(1)');
fs.writeFileSync(path.join(distDir, 'favicon.svg'), '<svg/>');

const app = createApp({ webDistDir: distDir });

afterAll(() => {
  fs.rmSync(distDir, { recursive: true, force: true });
});

describe('serving the frontend from the API origin', () => {
  it('serves the app shell at the root and on client-side routes, never cached', async () => {
    for (const url of ['/', '/boards/some-id', '/login']) {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.text).toContain('<div id="root">');
      expect(res.headers['cache-control']).toBe('no-cache');
    }
  });

  it('serves hashed assets as immutable', async () => {
    const res = await request(app).get('/assets/index-abc123.js');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it('serves other static files from the build', async () => {
    const res = await request(app).get('/favicon.svg');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/svg+xml');
  });

  it('keeps a missing API route a JSON 404 instead of the app shell', async () => {
    const res = await request(app).get('/api/missing');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: expect.objectContaining({ code: 'not_found' }) });
  });

  it('keeps a missing asset a 404, so a stale chunk fails loudly instead of loading HTML', async () => {
    const res = await request(app).get('/assets/gone-123.js');

    expect(res.status).toBe(404);
  });

  it('answers /health as JSON, not with the app', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok' });
  });

  it('sends the security headers on every response', async () => {
    const res = await request(app).get('/');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('without a frontend build (dev)', () => {
  it('does not serve anything at the root', async () => {
    // WEB_DIST_DIR is unset in the test env, as in dev.
    const res = await request(createApp()).get('/');

    expect(res.status).toBe(404);
  });
});
