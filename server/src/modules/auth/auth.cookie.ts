import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env';
import type { SignedRefreshToken } from '../../lib/tokens';

export const REFRESH_COOKIE = 'devboard_refresh';

/**
 * httpOnly keeps the 7-day credential away from page JavaScript. The cookie is
 * always first-party: in production the API serves the frontend from its own
 * origin, and in dev localhost:5173 and :4000 are one site. So it can be Lax, which also
 * keeps another site from making the browser POST to /refresh with it (CSRF).
 * A cross-site cookie would need SameSite=None, which Safari blocks outright.
 */
function cookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth',
  };
}

export function setRefreshCookie(res: Response, token: SignedRefreshToken): void {
  res.cookie(REFRESH_COOKIE, token.token, { ...cookieOptions(), expires: token.expiresAt });
}

/** cookie-parser types `req.cookies` as `any`; narrowed here where it enters our code. */
export function readRefreshCookie(req: Request): string | undefined {
  const cookies: unknown = req.cookies;
  if (typeof cookies !== 'object' || cookies === null) return undefined;

  const value = (cookies as Record<string, unknown>)[REFRESH_COOKIE];
  return typeof value === 'string' ? value : undefined;
}

export function clearRefreshCookie(res: Response): void {
  // Browsers only clear a cookie when path and security attributes match.
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
}
