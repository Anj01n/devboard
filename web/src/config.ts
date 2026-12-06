const raw = import.meta.env.VITE_API_URL;

/**
 * VITE_* values are baked in at build time, so a deploy without VITE_API_URL
 * ships a bundle with no API address. The app refuses to start and says so
 * (main.tsx) rather than quietly calling the wrong host.
 */
export const configError = raw
  ? null
  : 'VITE_API_URL is not set. It must be defined when the app is built (see the README).';

/**
 * "/" in production, where the API serves this app from the same origin: HTTP
 * paths stay relative and the socket connects to the page's own host.
 * An absolute URL in dev, where Vite and the API run on different ports.
 */
export const API_URL = (raw ?? '').replace(/\/+$/, '');
