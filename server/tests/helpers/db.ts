import { prisma } from '../../src/lib/prisma';
import { assertSafeTestDatabase } from '../setup/test-env';

/**
 * Empties every table. Called in `beforeEach`, so each test starts from a
 * known-empty database and no test can pass because of another's leftovers.
 *
 * TRUNCATE rather than deleteMany: one statement, no per-row cost, and CASCADE
 * handles foreign-key order so this does not need to know it.
 */
export async function resetDatabase(): Promise<void> {
  assertSafeTestDatabase();
  await prisma.$executeRaw`TRUNCATE TABLE "cards", "columns", "memberships", "refresh_tokens", "boards", "users" CASCADE`;
}

/**
 * The board as stored — columns and cards in database order, with their raw
 * position values — read straight from the database rather than through the
 * API, so ordering tests check the source of truth, not a serialiser.
 */
export async function readLayout(boardId: string) {
  return prisma.column.findMany({
    where: { boardId },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      title: true,
      position: true,
      cards: {
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        select: { id: true, title: true, position: true },
      },
    },
  });
}

/** "To Do[A,B] Done[C]" — compact, so a failed assertion reads at a glance. */
export async function describeLayout(boardId: string): Promise<string> {
  const columns = await readLayout(boardId);
  return columns.map((c) => `${c.title}[${c.cards.map((k) => k.title).join(',')}]`).join(' ');
}

/**
 * The invariant the dense-integer strategy promises: in every list, positions
 * are exactly 0..n-1 — no gaps, no duplicates. Returns the offending list for a
 * useful failure message, or null when the invariant holds.
 */
export async function findPositionViolation(boardId: string): Promise<string | null> {
  const columns = await readLayout(boardId);

  const columnPositions = columns.map((c) => c.position);
  if (columnPositions.some((p, i) => p !== i)) {
    return `column positions are [${columnPositions.join(',')}]`;
  }

  for (const column of columns) {
    const cardPositions = column.cards.map((c) => c.position);
    if (cardPositions.some((p, i) => p !== i)) {
      return `cards in "${column.title}" have positions [${cardPositions.join(',')}]`;
    }
  }
  return null;
}
