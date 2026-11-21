import { API_URL } from '../config';
import { getAccessToken, setAccessToken } from '../lib/access-token';
import { getSocketId } from '../lib/socket';
import { ApiError } from './errors';
import type { Session } from './types';

/*
 * The server rotates refresh tokens and treats a reused one as theft, revoking
 * every session. Two refreshes with the same cookie — parallel 401s, StrictMode
 * running an effect twice, two tabs loading at once — would log an honest user
 * out. So refreshes are single-flight within a tab and serialised across tabs
 * with a Web Lock; the second one then sends the already-rotated cookie.
 */

type Listener = () => void;
const sessionExpiredListeners = new Set<Listener>();

/** Fires when the server rejects a refresh: the user has to sign in again. */
export function onSessionExpired(listener: Listener): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

async function rawFetch(path: string, init: RequestInit): Promise<Response> {
  try {
    // Without `include` the browser drops the refresh cookie on a cross-origin request.
    return await fetch(`${API_URL}${path}`, { ...init, credentials: 'include' });
  } catch (error) {
    // Cancellation is not a failure; TanStack Query must see it as an abort.
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw ApiError.network();
  }
}

async function withCrossTabLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && 'locks' in navigator) {
    // `await` unwraps both shapes that different DOM typings give request().
    return await navigator.locks.request('devboard:refresh-session', fn);
  }
  return await fn();
}

async function performRefresh(): Promise<Session | null> {
  const res = await rawFetch('/api/auth/refresh', { method: 'POST' });

  if (res.status === 401) {
    setAccessToken(null);
    sessionExpiredListeners.forEach((listener) => listener());
    return null;
  }
  if (!res.ok) {
    // A 500 says nothing about the session, so it must not log the user out.
    throw ApiError.fromResponse(res.status, await res.json().catch(() => null));
  }

  const session = (await res.json()) as Session;
  setAccessToken(session.accessToken);
  return session;
}

let inFlight: Promise<Session | null> | null = null;

/** Resolves to null when there is no valid session; rejects only on network or server errors. */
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
  /** For auth endpoints: a 401 from /login means a wrong password, not an expired token. */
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

  // Asserted, not validated: the server is ours and tested.
  return body as T;
}

/** Attaches the access token; on a 401 refreshes once and retries once. */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const sentWith = getAccessToken();
  const res = await send(path, options, sentWith);

  if (res.status !== 401 || options.skipAuthRetry) return parse<T>(res);

  // Another request may have refreshed while this one was in flight; rotating
  // the cookie again would be pointless.
  const current = getAccessToken();
  const token =
    current && current !== sentWith ? current : ((await refreshSession())?.accessToken ?? null);

  if (!token) throw ApiError.sessionExpired();

  // One retry only: a fresh token being rejected means something other than expiry.
  return parse<T>(await send(path, options, token));
}
