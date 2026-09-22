const apiUrl = import.meta.env.VITE_API_URL;

// Fail at startup, not on the first request: a missing API URL in a deploy
// would otherwise surface as requests to "undefined/api/...".
if (!apiUrl) {
  throw new Error('VITE_API_URL is not set — see web/.env.development');
}

/** Base URL of the API, without a trailing slash. */
export const API_URL = apiUrl.replace(/\/+$/, '');
