import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The refresh logic is the part of the frontend where a bug is invisible in
 * normal use and fatal when it hits: two refreshes with the same cookie make
 * the server's reuse detection log the user out everywhere. These tests pin the
 * guarantees with a fake server whose timing the test controls exactly.
 */

type Handler = (auth: string | null) => Promise<Response> | Response;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const unauthorized = () =>
  json(401, { error: { code: 'unauthorized', message: 'Invalid or expired access token' } });

const session = (token: string) => ({
  user: { id: 'u1', email: 'alice@test.local', name: 'Alice' },
  accessToken: token,
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Lets every already-resolved promise chain run to its next real wait. */
const settle = () => new Promise((r) => setTimeout(r, 10));

/** A fake API that records every request and routes by path. */
function fakeServer(routes: Record<string, Handler>) {
  const calls: Array<{ path: string; auth: string | null }> = [];

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init?: RequestInit) => {
      const path = new URL(input).pathname;
      const auth = new Headers(init?.headers).get('Authorization');
      calls.push({ path, auth });
      const handler = routes[path];
      if (!handler) throw new Error(`unexpected request to ${path}`);
      return handler(auth);
    }),
  );

  return {
    count: (path: string) => calls.filter((c) => c.path === path).length,
    authsFor: (path: string) => calls.filter((c) => c.path === path).map((c) => c.auth),
  };
}

/** Fresh module state per test: the token, the in-flight promise, the listeners. */
async function load() {
  vi.resetModules();
  const client = await import('./client');
  const token = await import('../lib/access-token');
  return { ...client, ...token };
}

/** Accepts only the "fresh" token — anything else is expired. */
const boardsRoute: Handler = (auth) =>
  auth === 'Bearer fresh' ? json(200, { boards: [] }) : unauthorized();

beforeEach(() => {
  // Default: no Web Locks, so the single-flight path is tested on its own.
  vi.stubGlobal('navigator', {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('single-flight refresh', () => {
  it('sends ONE refresh for many parallel 401s, then retries every request', async () => {
    const gate = deferred();
    const server = fakeServer({
      '/api/boards': boardsRoute,
      '/api/auth/refresh': async () => {
        await gate.promise;
        return json(200, session('fresh'));
      },
    });
    const { apiFetch, setAccessToken } = await load();
    setAccessToken('stale');

    const requests = Array.from({ length: 5 }, () => apiFetch('/api/boards'));
    await settle(); // all five have their 401 and are now waiting

    expect(server.count('/api/auth/refresh')).toBe(1);

    gate.resolve();
    await expect(Promise.all(requests)).resolves.toHaveLength(5);

    expect(server.count('/api/auth/refresh')).toBe(1);
    expect(server.authsFor('/api/boards').filter((a) => a === 'Bearer fresh')).toHaveLength(5);
  });

  it('collapses two simultaneous session restores into one request (StrictMode double effect)', async () => {
    const server = fakeServer({ '/api/auth/refresh': () => json(200, session('fresh')) });
    const { refreshSession } = await load();

    const first = refreshSession();
    const second = refreshSession();

    expect(second).toBe(first);
    await first;
    expect(server.count('/api/auth/refresh')).toBe(1);
  });

  it('starts a new refresh once the previous one has finished', async () => {
    const server = fakeServer({ '/api/auth/refresh': () => json(200, session('fresh')) });
    const { refreshSession } = await load();

    await refreshSession();
    await refreshSession();

    // Single-flight deduplicates CONCURRENT calls only; it is not a cache.
    expect(server.count('/api/auth/refresh')).toBe(2);
  });

  it('does not refresh again for a 401 that arrives after another refresh already succeeded', async () => {
    const slow401 = deferred();
    let boardsCalls = 0;
    const server = fakeServer({
      '/api/boards': async (auth) => {
        boardsCalls += 1;
        if (boardsCalls === 1) {
          await slow401.promise; // sent with the stale token, answered late
          return unauthorized();
        }
        return boardsRoute(auth);
      },
      '/api/auth/refresh': () => json(200, session('fresh')),
    });
    const { apiFetch, refreshSession, setAccessToken } = await load();
    setAccessToken('stale');

    const slowRequest = apiFetch('/api/boards');
    await settle();
    await refreshSession(); // some other request refreshed meanwhile
    slow401.resolve();

    await expect(slowRequest).resolves.toEqual({ boards: [] });
    // The late 401 was sent with a token that has since been replaced, so it
    // retried with the current one instead of rotating the cookie again.
    expect(server.count('/api/auth/refresh')).toBe(1);
  });
});

describe('when the session is over', () => {
  it('rejects every waiting request, clears the token and notifies once', async () => {
    const server = fakeServer({
      '/api/boards': boardsRoute,
      '/api/auth/refresh': () =>
        json(401, { error: { code: 'unauthorized', message: 'Refresh token expired' } }),
    });
    const { apiFetch, getAccessToken, onSessionExpired, setAccessToken } = await load();
    const expired = vi.fn();
    onSessionExpired(expired);
    setAccessToken('stale');

    const results = await Promise.allSettled(
      Array.from({ length: 3 }, () => apiFetch('/api/boards')),
    );

    for (const result of results) {
      expect(result.status).toBe('rejected');
      expect((result as PromiseRejectedResult).reason).toMatchObject({ code: 'session_expired' });
    }
    expect(server.count('/api/auth/refresh')).toBe(1);
    expect(expired).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
  });

  it('does NOT end the session when the refresh fails for network reasons', async () => {
    fakeServer({
      '/api/boards': boardsRoute,
      '/api/auth/refresh': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    const { apiFetch, getAccessToken, onSessionExpired, setAccessToken } = await load();
    const expired = vi.fn();
    onSessionExpired(expired);
    setAccessToken('stale');

    await expect(apiFetch('/api/boards')).rejects.toMatchObject({ code: 'network_error' });
    // An unreachable server says nothing about whether the session is valid.
    expect(expired).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe('stale');
  });
});

describe('retry rules', () => {
  it('never treats a 401 from login as an expired token', async () => {
    const server = fakeServer({
      '/api/auth/login': () =>
        json(401, { error: { code: 'unauthorized', message: 'Invalid email or password' } }),
      '/api/auth/refresh': () => json(200, session('fresh')),
    });
    const { apiFetch } = await load();

    await expect(
      apiFetch('/api/auth/login', { method: 'POST', body: {}, skipAuthRetry: true }),
    ).rejects.toMatchObject({ status: 401, message: 'Invalid email or password' });
    expect(server.count('/api/auth/refresh')).toBe(0);
  });

  it('retries only once — a second 401 is reported, not looped on', async () => {
    const server = fakeServer({
      '/api/boards': () => unauthorized(), // rejects even the fresh token
      '/api/auth/refresh': () => json(200, session('fresh')),
    });
    const { apiFetch, setAccessToken } = await load();
    setAccessToken('stale');

    await expect(apiFetch('/api/boards')).rejects.toMatchObject({ status: 401 });
    expect(server.count('/api/boards')).toBe(2);
    expect(server.count('/api/auth/refresh')).toBe(1);
  });
});

describe('cross-tab coordination', () => {
  it('runs the refresh inside a Web Lock shared by all tabs', async () => {
    fakeServer({ '/api/auth/refresh': () => json(200, session('fresh')) });
    const request = vi.fn((_name: string, fn: () => Promise<unknown>) => fn());
    vi.stubGlobal('navigator', { locks: { request } });
    const { refreshSession } = await load();

    await refreshSession();

    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[0]).toBe('devboard:refresh-session');
  });
});
