import { prisma } from '../../lib/prisma';
import { HttpError } from '../../lib/http-error';
import type { CreateColumnInput, MoveColumnInput, UpdateColumnInput } from './column.schema';

const columnSelect = {
  id: true,
  boardId: true,
  title: true,
  position: true,
} as const;

/*
 * Positions are dense integers 0..n-1. A move shifts its neighbours with one
 * bulk UPDATE, inside a transaction so no reader sees the intermediate state.
 * That intermediate state (two rows sharing a position) is also why
 * (board_id, position) has a plain index, not a UNIQUE constraint.
 * Fractional keys would write one row per move, but buy nothing at tens of
 * columns per board.
 */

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

/** Cards cascade with the column; the positions after it close the gap. */
export async function deleteColumn(columnId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const column = await tx.column.delete({
      where: { id: columnId },
      select: { boardId: true, position: true },
    });

    await tx.column.updateMany({
      where: { boardId: column.boardId, position: { gt: column.position } },
      data: { position: { decrement: 1 } },
    });
  });
}

export async function moveColumn(columnId: string, input: MoveColumnInput) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.column.findUniqueOrThrow({
      where: { id: columnId },
      select: { boardId: true, position: true },
    });

    const total = await tx.column.count({ where: { boardId: current.boardId } });
    // A drag past the end is a normal gesture, so it is clamped rather than rejected.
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

export async function getColumn(columnId: string) {
  const column = await prisma.column.findUnique({
    where: { id: columnId },
    select: columnSelect,
  });
  if (!column) throw HttpError.notFound('Column not found');
  return column;
}
