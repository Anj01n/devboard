import type { Request, RequestHandler } from 'express';
import { HttpError } from '../lib/http-error';
import { verifyAccessToken } from '../lib/tokens';

/** Never touches the database: the signature alone proves the token is ours and current. */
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

/** Throws if the guard was not mounted, rather than letting `undefined` reach a query. */
export function getUserId(req: Request): string {
  if (!req.userId) {
    throw new Error('getUserId() called on a route without the requireAuth guard');
  }
  return req.userId;
}
