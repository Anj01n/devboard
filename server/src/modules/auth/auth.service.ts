import bcrypt from 'bcrypt';
import { isUniqueViolation, prisma } from '../../lib/prisma';
import { HttpError } from '../../lib/http-error';
import {
  hashRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  type SignedRefreshToken,
} from '../../lib/tokens';
import { createWelcomeBoard } from '../boards/welcome-board';
import type { LoginInput, RegisterInput } from './auth.schema';

/** About 250ms per hash: unnoticeable at login, expensive for mass guessing. */
const BCRYPT_COST = 12;

/**
 * Compared against when the email is unknown, so a failed login takes the same
 * time either way and response time does not reveal which emails exist.
 */
const DUMMY_PASSWORD_HASH = '$2b$12$xDv53PRMTwsrxwkJkGnVHeqyAVnsgGRJb/mZgMfFODkEnReUSSVie';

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

export interface RegisterResult extends AuthResult {
  /** Tells the client where to take a new user without fetching the board list first. */
  welcomeBoardId: string;
}

const toPublicUser = (user: PublicUser): PublicUser => ({
  id: user.id,
  email: user.email,
  name: user.name,
});

async function issueTokens(user: PublicUser): Promise<AuthResult> {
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

export async function register(input: RegisterInput): Promise<RegisterResult> {
  // Outside the transaction: 250ms of hashing must not hold a database connection.
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

  try {
    const { user, welcomeBoardId } = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { email: input.email, name: input.name, passwordHash },
      });
      return { user: created, welcomeBoardId: await createWelcomeBoard(tx, created.id) };
    });
    return { ...(await issueTokens(user)), welcomeBoardId };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw HttpError.conflict('This email is already registered');
    }
    throw error;
  }
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  const passwordMatches = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  // One message for both cases, so the client cannot tell them apart.
  if (!user || !passwordMatches) {
    throw HttpError.unauthorized('Invalid email or password');
  }

  return issueTokens(user);
}

/** Refresh tokens are single-use: each refresh revokes the presented token. */
export async function refresh(rawToken: string | undefined): Promise<AuthResult> {
  if (!rawToken) throw HttpError.unauthorized('Missing refresh token');

  // Forged or expired tokens fail here without touching the database.
  const userIdFromToken = verifyRefreshToken(rawToken);
  if (!userIdFromToken) throw HttpError.unauthorized('Invalid refresh token');

  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(rawToken) },
    include: { user: true },
  });

  if (!stored) throw HttpError.unauthorized('Refresh token is not recognised');

  if (stored.revokedAt) {
    // A rotated token presented again is most likely a stolen copy. Victim and
    // thief are indistinguishable, so every session of the user is revoked.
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

    // Compare-and-set: of two concurrent refreshes with the same token only one
    // matches `revokedAt: null`; the other throws and its insert rolls back.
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

/** Silent about unknown tokens: logout reports nothing to the caller. */
export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;

  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashRefreshToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getCurrentUser(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  // A still-valid access token can outlive its account.
  if (!user) throw HttpError.unauthorized('Account no longer exists');
  return toPublicUser(user);
}
