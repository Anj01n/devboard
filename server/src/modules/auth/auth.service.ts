import bcrypt from 'bcrypt';
import { prisma } from '../../lib/prisma';
import { Prisma } from '../../generated/prisma/client';
import { HttpError } from '../../lib/http-error';
import {
  hashRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  type SignedRefreshToken,
} from '../../lib/tokens';
import type { LoginInput, RegisterInput } from './auth.schema';

/**
 * Cost factor: each +1 doubles the work. 12 is the current sensible default —
 * roughly 250ms per hash on this hardware, which is unnoticeable for a human
 * logging in and brutally expensive for someone testing millions of guesses.
 * bcrypt salts every hash automatically, so identical passwords never produce
 * identical hashes and one rainbow table cannot cover two users.
 */
const BCRYPT_COST = 12;

/**
 * A real bcrypt hash of a random string nobody knows.
 *
 * Used when login is attempted for an email that does not exist: we compare
 * against this instead of returning early, so a failed login costs the same
 * ~250ms whether or not the account exists. Without it, response time alone
 * tells an attacker which emails are registered (user enumeration).
 */
const DUMMY_PASSWORD_HASH = '$2b$12$xDv53PRMTwsrxwkJkGnVHeqyAVnsgGRJb/mZgMfFODkEnReUSSVie';

/** What the client is allowed to see — note the absence of passwordHash. */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: SignedRefreshToken;
}

const toPublicUser = (user: { id: string; email: string; name: string }): PublicUser => ({
  id: user.id,
  email: user.email,
  name: user.name,
});

/** Signs a new pair and records the refresh token so it can be revoked later. */
async function issueTokens(user: { id: string; email: string; name: string }): Promise<AuthResult> {
  const refreshToken = signRefreshToken(user.id);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken.token),
      expiresAt: refreshToken.expiresAt,
    },
  });

  return { user: toPublicUser(user), accessToken: signAccessToken(user.id), refreshToken };
}

export async function register(input: RegisterInput): Promise<AuthResult> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

  try {
    const user = await prisma.user.create({
      data: { email: input.email, name: input.name, passwordHash },
    });
    return await issueTokens(user);
  } catch (error) {
    // We do NOT check "does this email exist?" first. Two simultaneous requests
    // would both pass such a check and only then collide. The UNIQUE index is
    // the single source of truth; P2002 is Prisma's code for violating it.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw HttpError.conflict('This email is already registered');
    }
    throw error;
  }
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  // Same work, same error message, same timing for "no such user" and
  // "wrong password" — the client cannot tell the two apart.
  const passwordMatches = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  if (!user || !passwordMatches) {
    throw HttpError.unauthorized('Invalid email or password');
  }

  return issueTokens(user);
}

/**
 * Exchanges a refresh token for a new pair, ROTATING it: the presented token is
 * revoked and a fresh one takes its place. A refresh token is therefore
 * single-use, which bounds the damage of a leaked one.
 */
export async function refresh(rawToken: string | undefined): Promise<AuthResult> {
  if (!rawToken) throw HttpError.unauthorized('Missing refresh token');

  // Cheap check first: a forged or expired token dies here without a DB round trip.
  const userIdFromToken = verifyRefreshToken(rawToken);
  if (!userIdFromToken) throw HttpError.unauthorized('Invalid refresh token');

  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(rawToken) },
    include: { user: true },
  });

  if (!stored) throw HttpError.unauthorized('Refresh token is not recognised');

  if (stored.revokedAt) {
    /**
     * The token was already rotated, yet someone is presenting it again.
     * The legitimate client would be holding its replacement, so this is most
     * likely a stolen copy being replayed. We cannot tell victim from thief,
     * so we revoke the user's ENTIRE token family and force a fresh login.
     */
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw HttpError.unauthorized('Refresh token reuse detected — all sessions were revoked');
  }

  if (stored.expiresAt <= new Date()) {
    throw HttpError.unauthorized('Refresh token expired');
  }

  const nextToken = signRefreshToken(stored.userId);

  await prisma.$transaction(async (tx) => {
    const created = await tx.refreshToken.create({
      data: {
        userId: stored.userId,
        tokenHash: hashRefreshToken(nextToken.token),
        expiresAt: nextToken.expiresAt,
      },
    });

    // Compare-and-set: the `revokedAt: null` in the WHERE clause is the guard.
    // If two requests race with the same token, only one UPDATE matches a row;
    // the loser sees count 0, throws, and its `create` above is rolled back
    // with the transaction. Without this, both would succeed and one stolen
    // token would quietly become two valid sessions.
    const claimed = await tx.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date(), replacedByTokenId: created.id },
    });

    if (claimed.count === 0) {
      throw HttpError.unauthorized('Refresh token was already used');
    }
  });

  return {
    user: toPublicUser(stored.user),
    accessToken: signAccessToken(stored.userId),
    refreshToken: nextToken,
  };
}

/**
 * Revokes the presented token. Deliberately silent about unknown tokens:
 * logging out is not an operation that should report anything back to a caller
 * holding a token we do not recognise.
 */
export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;

  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashRefreshToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getCurrentUser(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  // The access token is valid, but the account is gone — e.g. deleted while the
  // 15-minute token was still alive.
  if (!user) throw HttpError.unauthorized('Account no longer exists');
  return toPublicUser(user);
}
