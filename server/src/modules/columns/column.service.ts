import { prisma } from '../../lib/prisma';
import { HttpError } from '../../lib/http-error';
import type { CreateColumnInput, MoveColumnInput, UpdateColumnInput } from './column.schema';

const columnSelect = {
  id: true,
  boardId: true,
  title: true,
  position: true,
} as const;

/**
 * ── Ordering strategy: dense integers, 0..n-1 ──────────────────────────────
 *
 * A move shifts its neighbours instead of inventing a value between them. The
 * cost is that a move writes more than one row — but crucially it is a fixed
 * number of STATEMENTS, not one per row: the shift is a single bulk UPDATE
 * whose cost does not grow with the length of the list.
 *
 * Everything runs in a transaction, because the intermediate state (two rows
 * briefly sharing a position, or a gap) must never be visible to a concurrent
 * reader. This is also exactly why the schema puts a plain index, not a UNIQUE
 * constraint, on (board_id, position): a non-deferrable unique constraint would
 * reject that intermediate state and the shift could not be expressed at all.
 *
 * The alternative — fractional or LexoRank-style keys — writes one row per
 * move, and would be the right call for very long lists or for conflict-free
 * concurrent inserts. With tens of columns per board, it buys nothing here.
 */

/** Appends to the end of the board. */
export function createColumn(boardId: string, input: CreateColumnInput) {
  return prisma.$transaction(async (tx) => {
    const last = await tx.column.aggregate({
      where: { boardId },
      _max: { position: true },
    });

    return tx.column.create({
      data: {
        boardId,
        title: input.title,
        position: (last._max.position ?? -1) + 1,
      },
      select: columnSelect,
    });
  });
}

export function updateColumn(columnId: string, input: UpdateColumnInput) {
  return prisma.column.update({
    where: { id: columnId },
    data: { title: input.title },
    select: columnSelect,
  });
}

/** Deletes the column (its cards cascade) and closes the gap it leaves behind. */
export async function deleteColumn(columnId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const column = await tx.column.delete({
      where: { id: columnId },
      select: { boardId: true, position: true },
    });

    // Without this the board would be left with positions like 0,1,3 — still
    // correctly ordered, but no longer dense, and every later move would have
    // to reason about holes.
    await tx.column.updateMany({
      where: { boardId: column.boardId, position: { gt: column.position } },
      data: { position: { decrement: 1 } },
    });
  });
}

/**
 * Moves a column to `position` within its board.
 *
 * Direction matters. Moving DOWN means every column strictly between the old
 * and new slot shifts up by one; moving UP means they shift down. Doing both
 * with one generic statement is possible but reads worse than two explicit
 * branches, and this is code meant to be read.
 */
export async function moveColumn(columnId: string, input: MoveColumnInput) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.column.findUniqueOrThrow({
      where: { id: columnId },
      select: { boardId: true, position: true },
    });

    const total = await tx.column.count({ where: { boardId: current.boardId } });
    // A drag past the end is a normal gesture — clamp rather than reject.
    const to = Math.min(input.position, total - 1);
    const from = current.position;

    if (to !== from) {
      if (to > from) {
        await tx.column.updateMany({
          where: {
            boardId: current.boardId,
            position: { gt: from, lte: to },
          },
          data: { position: { decrement: 1 } },
        });
      } else {
        await tx.column.updateMany({
          where: {
            boardId: current.boardId,
            position: { gte: to, lt: from },
          },
          data: { position: { increment: 1 } },
        });
      }

      await tx.column.update({ where: { id: columnId }, data: { position: to } });
    }

    return tx.column.findMany({
      where: { boardId: current.boardId },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: columnSelect,
    });
  });
}

/** Used by the move endpoint's response and by tests. */
export async function getColumn(columnId: string) {
  const column = await prisma.column.findUnique({
    where: { id: columnId },
    select: columnSelect,
  });
  if (!column) throw HttpError.notFound('Column not found');
  return column;
}
