const raw = import.meta.env.VITE_API_URL;

/**
 * VITE_* values are baked in at BUILD time, not read at runtime — so a deploy
 * that forgets to set VITE_API_URL produces a bundle with no API address at
 * all. `.env.development` only applies to `vite dev`; a production build takes
 * the value from the build environment.
 *
 * Rather than defaulting to something plausible (requests would then quietly
 * go to the wrong host, or to "undefined/api/..."), the app refuses to start
 * and says why — see main.tsx, which renders this message instead of the
 * blank page a thrown module-level error would leave behind.
 */
export const configError = raw
  ? null
  : 'VITE_API_URL is not set. It must be defined when the app is built — see web/README or .env.development.';

/** Base URL of the API, without a trailing slash. */
export const API_URL = (raw ?? '').replace(/\/+$/, '');
