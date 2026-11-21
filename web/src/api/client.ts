import { API_URL } from '../config';
import { getAccessToken, setAccessToken } from '../lib/access-token';
import { getSocketId } from '../lib/socket';
import { ApiError } from './errors';
import type { Session } from './types';

/* ──────────────────────────────────────────────────────────────────────────
 * Why refreshing needs coordination at all
 *
 * The server ROTATES refresh tokens: every /refresh revokes the token it was
 * given and issues a new one. And it treats a revoked token coming back as
 * theft — it then revokes every session the user has.
 *
 * So two refreshes sent with the same cookie are fatal, even from one honest
 * user. The first rotates the cookie; the second arrives carrying the old one,
 * looks exactly like a replayed stolen token, and logs the user out everywhere.
 * That happens far more easily than it sounds:
 *
 *   - the access token expires while a page is loading several queries: each
 *     one gets a 401 and would start its own refresh;
 *   - React StrictMode runs effects twice in development, so the "restore the
 *     session on load" effect would refresh twice on every page load;
 *   - two open tabs restore their sessions at the same moment.
 *
 * Two layers of defence below:
 *   1. single-flight — within one tab, however many callers ask for a refresh,
 *      only one request is sent and everyone awaits the same promise;
 *   2. a Web Lock — across tabs, refreshes are serialised, so the second tab's
 *      request only goes out after the first has finished. The cookie jar is
 *      shared, so by then the browser attaches the NEW cookie, and rotation
 *      simply happens twice in a row instead of colliding.
 * ────────────────────────────────────────────────────────────────────────── */

type Listener = () => void;
const sessionExpiredListeners = new Set<Listener>();

/**
 * Called when a refresh is rejected by the server: the session is over and the
 * user has to sign in again. Returns an unsubscribe function.
 */
export function onSessionExpired(listener: Listener): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

async function rawFetch(path: string, init: RequestInit): Promise<Response> {
  try {
    // `credentials: 'include'` is what makes the browser send and store the
    // refresh cookie on a cross-origin request (5173 -> 4000). Without it the
    // cookie is silently dropped. The server's CORS config has to agree:
    // `credentials: true` and an exact origin, never '*'.
    return await fetch(`${API_URL}${path}`, { ...init, credentials: 'include' });
  } catch (error) {
    // Cancellation is not a failure — let TanStack Query see it as such.
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw ApiError.network();
  }
}

/** Runs `fn` while holding a lock shared by every tab of this origin. */
async function withCrossTabLock<T>(fn: () => Promise<T>): Promise<T> {
  // Web Locks is available in every current browser; the fallback keeps the
  // code working anywhere it is not (single-flight still protects one tab).
  if (typeof navigator !== 'undefined' && 'locks' in navigator) {
    // `await`, not a plain return: older DOM typings declare request() as
    // `Promise<T>` rather than `Promise<Awaited<T>>`, which makes this a
    // Promise<Promise<T>> for them. Awaiting unwraps either shape, so the code
    // type-checks whichever TypeScript version an editor happens to use.
    return await navigator.locks.request('devboard:refresh-session', fn);
  }
  return await fn();
}

async function performRefresh(): Promise<Session | null> {
  const res = await rawFetch('/api/auth/refresh', { method: 'POST' });

  if (res.status === 401) {
    // The server says the session is over (expired, revoked, logged out).
    setAccessToken(null);
    sessionExpiredListeners.forEach((listener) => listener());
    return null;
  }
  if (!res.ok) {
    // A 500 or similar is NOT a verdict on the session — do not log out.
    throw ApiError.fromResponse(res.status, await res.json().catch(() => null));
  }

  const session = (await res.json()) as Session;
  setAccessToken(session.accessToken);
  return session;
}

let inFlight: Promise<Session | null> | null = null;

/**
 * Exchanges the refresh cookie for a new session. Single-flight: while one
 * refresh is running, every other caller receives the SAME promise instead of
 * starting a second request.
 *
 * Resolves to null when there is no valid session. Rejects only on network or
 * server errors, which say nothing about whether the session is still valid.
 */
export function refreshSession(): Promise<Session | null> {
  inFlight ??= withCrossTabLock(performRefresh).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /**
   * For the auth endpoints themselves. A 401 from /login means "wrong
   * password", not "token expired" — refreshing in response would be wrong.
   */
  skipAuthRetry?: boolean;
}

function send(path: string, options: RequestOptions, token: string | null): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  // The server skips this socket when broadcasting: we already applied the change.
  const socketId = getSocketId();
  if (socketId) headers['X-Socket-Id'] = socketId;

  return rawFetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;

  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw ApiError.fromResponse(res.status, body);

  // Trust boundary: the shape is asserted, not validated. The server is ours
  // and covered by tests; validating every response would duplicate its
  // schemas for little gain at this size.
  return body as T;
}

/**
 * The one function every API call goes through. Attaches the access token, and
 * on a 401 refreshes the session once and retries the request once.
 */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const sentWith = getAccessToken();
  const res = await send(path, options, sentWith);

  if (res.status !== 401 || options.skipAuthRetry) return parse<T>(res);

  // This request may have been in flight while ANOTHER one already refreshed.
  // If the token has changed since we sent ours, there is nothing to refresh —
  // just retry with the current token. Refreshing again would rotate the
  // cookie for no reason.
  const current = getAccessToken();
  const token =
    current && current !== sentWith ? current : ((await refreshSession())?.accessToken ?? null);

  if (!token) throw ApiError.sessionExpired();

  // Exactly one retry. If the fresh token is rejected too, something other than
  // expiry is wrong, and looping would only hide it.
  return parse<T>(await send(path, options, token));
}
