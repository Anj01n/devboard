import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';

/**
 * Two tokens with deliberately different jobs.
 *
 * ACCESS token — short-lived (15m), sent in the Authorization header, never
 * touches the database. Every protected request verifies it with a signature
 * check only, which is what makes the API cheap to scale. The price of that
 * speed: it cannot be revoked, so it must expire quickly.
 *
 * REFRESH token — long-lived (7d), lives in an httpOnly cookie the frontend's
 * JavaScript cannot read, and IS backed by a database row. That row is what
 * makes logout and revocation possible at all.
 */

/** The TTLs are validated as strings; jsonwebtoken wants its own literal type. */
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
  // `jti` is not for lookup — we look up by hash. It guarantees that two tokens
  // issued to the same user in the same second are still different strings, and
  // therefore produce different hashes (the column is UNIQUE).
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
    // Signature failure, expiry and malformed input are all the same to a
    // caller: the token is not usable. Never leak which one it was.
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
