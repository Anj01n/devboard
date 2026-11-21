import { prisma } from '../../src/lib/prisma';
import { assertSafeTestDatabase } from '../setup/test-env';

/** One TRUNCATE ... CASCADE: no per-row cost and no foreign-key ordering to get right. */
export async function resetDatabase(): Promise<void> {
  assertSafeTestDatabase();
  await prisma.$executeRaw`TRUNCATE TABLE "activity_events", "cards", "columns", "memberships", "refresh_tokens", "boards", "users" CASCADE`;
}

/** Read from the database, not the API, so ordering tests check the source of truth. */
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

/** Every list must hold exactly positions 0..n-1. Returns the offending list, or null. */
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
