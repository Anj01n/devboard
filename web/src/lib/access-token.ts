/**
 * The access token lives in a module variable — in memory, and nowhere else.
 *
 * Not in localStorage: anything there is readable by any script on the page,
 * so a single XSS bug hands over the token, and it survives the tab closing.
 * Memory is also readable by an XSS payload while the page is open, but the
 * token dies with the tab and expires in 15 minutes anyway.
 *
 * The price is that a page reload forgets it. That is what the httpOnly refresh
 * cookie is for: on load, the app exchanges the cookie for a fresh access token
 * (see AuthProvider). JavaScript can never read that cookie — only send it.
 */
let accessToken: string | null = null;

export const getAccessToken = (): string | null => accessToken;

export const setAccessToken = (token: string | null): void => {
  accessToken = token;
};
