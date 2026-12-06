import { rateLimit } from 'express-rate-limit';
import { HttpError } from '../lib/http-error';
import { getUserId } from './require-auth';

/**
 * Keyed by user, not IP: the caller is authenticated, and one IP can be a whole
 * office behind NAT. The store is in-memory, which is correct for a single
 * instance; running several would need a shared store such as Redis.
 */
export const inviteRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => getUserId(req),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(HttpError.tooManyRequests('Too many invites. Try again later.'));
  },
  // Behind the hosting proxy every request carries X-Forwarded-For. That check
  // guards IP-keyed limits; this one never reads the IP.
  validate: { xForwardedForHeader: false },
});
