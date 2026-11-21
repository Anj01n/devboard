const raw = import.meta.env.VITE_API_URL;

/**
 * VITE_* values are baked in at build time, so a deploy without VITE_API_URL
 * ships a bundle with no API address. The app refuses to start and says so
 * (main.tsx) rather than quietly calling the wrong host.
 */
export const configError = raw
  ? null
  : 'VITE_API_URL is not set. It must be defined when the app is built — see web/README or .env.development.';

export const API_URL = (raw ?? '').replace(/\/+$/, '');
