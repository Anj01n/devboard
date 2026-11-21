import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env';
import type { SignedRefreshToken } from '../../lib/tokens';

export const REFRESH_COOKIE = 'devboard_refresh';

/**
 * httpOnly keeps the 7-day credential away from page JavaScript. In production
 * the frontend and API are different sites, which needs SameSite=None, and None
 * is only accepted with Secure (HTTPS) — so dev over http uses Lax. CORS must
 * allow the same origin, or the cookie is attached to a request that is refused.
 */
function cookieOptions(): CookieOptions {
  const crossSite = env.NODE_ENV === 'production';

  return {
    httpOnly: true,
    secure: crossSite,
    sameSite: crossSite ? 'none' : 'lax',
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
