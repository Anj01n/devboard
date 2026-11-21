import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';

/*
 * Access tokens (15m) are verified by signature alone, so they cannot be
 * revoked and must expire quickly. Refresh tokens (7d) live in an httpOnly
 * cookie and are backed by a database row, which is what makes logout and
 * revocation possible.
 */

// Validated as strings by env.ts; jsonwebtoken wants its own literal type.
const accessTtl = env.JWT_ACCESS_TTL as SignOptions['expiresIn'];
const refreshTtl = env.JWT_REFRESH_TTL as SignOptions['expiresIn'];

export function signAccessToken(userId: string): string {
  return jwt.sign({}, env.JWT_ACCESS_SECRET, { subject: userId, expiresIn: accessTtl });
}

export interface SignedRefreshToken {
  token: string;
  /** Taken from the token's own `exp`, so cookie, DB row and JWT expire together. */
  expiresAt: Date;
}

export function signRefreshToken(userId: string): SignedRefreshToken {
  // jti makes two tokens issued in the same second differ, so their hashes do too (UNIQUE column).
  const token = jwt.sign({ jti: crypto.randomUUID() }, env.JWT_REFRESH_SECRET, {
    subject: userId,
    expiresIn: refreshTtl,
  });

  const decoded = jwt.decode(token) as { exp?: number } | null;
  if (!decoded?.exp) throw new Error('Signed refresh token has no exp claim');

  return { token, expiresAt: new Date(decoded.exp * 1000) };
}

/** Returns the user id, or null for any invalid/expired/tampered token. */
function verifyWith(token: string, secret: string): string | null {
  try {
    const payload = jwt.verify(token, secret);
    if (typeof payload === 'string' || !payload.sub) return null;
    return payload.sub;
  } catch {
    // Expired, forged and malformed are deliberately indistinguishable.
    return null;
  }
}

export const verifyAccessToken = (token: string): string | null =>
  verifyWith(token, env.JWT_ACCESS_SECRET);

export const verifyRefreshToken = (token: string): string | null =>
  verifyWith(token, env.JWT_REFRESH_SECRET);

/** Only for a token verify already accepted: decode does not check the signature. */
export function accessTokenExpiry(token: string): Date | null {
  const decoded = jwt.decode(token);
  if (!decoded || typeof decoded === 'string' || !decoded.exp) return null;
  return new Date(decoded.exp * 1000);
}

/**
 * What actually goes into the database. See the RefreshToken model for why
 * this is SHA-256 and not bcrypt.
 */
export const hashRefreshToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex');
