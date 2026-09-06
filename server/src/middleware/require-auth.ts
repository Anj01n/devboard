import type { Request, RequestHandler } from 'express';
import { HttpError } from '../lib/http-error';
import { verifyAccessToken } from '../lib/tokens';

/**
 * Gate for protected routes. Note what it does NOT do: it never touches the
 * database. The signature alone proves the token was issued by us and has not
 * expired, which is the whole point of a stateless access token.
 */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;

  if (!header?.startsWith('Bearer ')) {
    next(HttpError.unauthorized('Missing Bearer token'));
    return;
  }

  const userId = verifyAccessToken(header.slice('Bearer '.length));
  if (!userId) {
    next(HttpError.unauthorized('Invalid or expired access token'));
    return;
  }

  req.userId = userId;
  next();
};

/**
 * Reads the id the guard attached. If the guard was never mounted on the route
 * this throws instead of returning `undefined` — a wiring mistake becomes a
 * 500 in development rather than a query that silently matches nothing.
 */
export function getUserId(req: Request): string {
  if (!req.userId) {
    throw new Error('getUserId() called on a route without the requireAuth guard');
  }
  return req.userId;
}
