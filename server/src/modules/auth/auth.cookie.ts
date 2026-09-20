import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env';
import type { SignedRefreshToken } from '../../lib/tokens';

export const REFRESH_COOKIE = 'devboard_refresh';

/**
 * Why the refresh token lives in a cookie and the access token does not.
 *
 * `httpOnly` means page JavaScript cannot read this value, so an XSS payload
 * cannot steal a 7-day credential. The access token is the opposite trade: the
 * frontend keeps it in memory (readable by JS, but gone on reload and dead in
 * 15 minutes). localStorage would be the worst of both — readable AND durable.
 *
 * `path` scopes the cookie to the auth routes, so it is not attached to every
 * board and card request that has no use for it.
 *
 * `sameSite` is the subtle one:
 *   - In dev the frontend is localhost:5173 and the API localhost:4000.
 *     Different ORIGINS, but the same SITE — the port is not part of a "site" —
 *     so `lax` is enough and the cookie is sent.
 *   - In production they are genuinely different sites (vercel.app vs
 *     onrender.com), which requires `none`, and `none` is only accepted
 *     together with `secure`. `secure` in turn requires HTTPS, which is why it
 *     cannot simply be switched on in local development over http.
 *
 * Either way this is only half the job: SameSite decides whether the browser
 * ATTACHES the cookie, while CORS decides whether the cross-origin request is
 * allowed at all. Both must agree — see the cors() setup in app.ts.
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
  // `expires` comes from the JWT's own exp claim, so the cookie cannot outlive
  // the token it carries.
  res.cookie(REFRESH_COOKIE, token.token, { ...cookieOptions(), expires: token.expiresAt });
}

/**
 * cookie-parser types `req.cookies` as `any`, and `any` silently satisfies every
 * parameter it is passed to — the type checker would not have caught a mistake
 * here. This narrows it back to something honest at the single point where the
 * value enters our code.
 */
export function readRefreshCookie(req: Request): string | undefined {
  const cookies: unknown = req.cookies;
  if (typeof cookies !== 'object' || cookies === null) return undefined;

  const value = (cookies as Record<string, unknown>)[REFRESH_COOKIE];
  return typeof value === 'string' ? value : undefined;
}

export function clearRefreshCookie(res: Response): void {
  // A browser only removes a cookie when name, path and the security
  // attributes all match the ones it was set with — hence the same options.
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
}
