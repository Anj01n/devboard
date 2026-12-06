const trimSlashes = (url: string) => url.replace(/\/+$/, '');

const apiRaw = import.meta.env.VITE_API_URL;

/**
 * Base for HTTP calls. "/" means same origin: in production Vercel proxies
 * /api to the backend, which is what makes the refresh cookie first-party.
 */
export const API_URL = trimSlashes(apiRaw ?? '');

/**
 * Vercel's proxy does not carry WebSocket upgrades, so the socket always goes
 * straight to the backend. It needs no cookie: the access token travels in the
 * handshake. Defaults to the API URL when that one is absolute, as in dev.
 */
export const SOCKET_URL = trimSlashes(
  import.meta.env.VITE_SOCKET_URL || (API_URL.startsWith('http') ? API_URL : ''),
);

/**
 * VITE_* values are baked in at build time, so a deploy without them ships a
 * bundle with no backend address. The app refuses to start and says so
 * (main.tsx) rather than quietly calling the wrong host.
 */
export const configError = !apiRaw
  ? 'VITE_API_URL is not set. It must be defined when the app is built (see the README).'
  : !SOCKET_URL
    ? 'VITE_SOCKET_URL is not set. It is required when VITE_API_URL is a relative path.'
    : null;
