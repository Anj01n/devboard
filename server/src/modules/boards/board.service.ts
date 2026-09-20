import { prisma } from '../../lib/prisma';
import { HttpError } from '../../lib/http-error';
import type { CreateBoardInput, UpdateBoardInput } from './board.schema';

/**
 * One place that decides which board columns are public. Using `select` rather
 * than returning the row wholesale means a field added to the model later does
 * not leak into the API by accident.
 */
const boardSelect = {
  id: true,
  title: true,
  ownerId: true,
  createdAt: true,
  updatedAt: true,
} as const;

/**
 * Creating a board also makes its creator a member with the OWNER role.
 *
 * Why both `ownerId` on the board AND a membership row — isn't that duplication?
 * They answer different questions. `ownerId` is a property of the board (and
 * the FK that cascades it away with its user). The membership makes permissions
 * UNIFORM: every access check, for owner and invited member alike, is the same
 * single lookup in one table. Without it, each guard would need two code paths.
 *
 * Prisma wraps a nested create in a transaction automatically, so a board can
 * never exist without its owner membership — no explicit $transaction needed.
 */
export function createBoard(userId: string, input: CreateBoardInput) {
  return prisma.board.create({
    data: {
      title: input.title,
      ownerId: userId,
      memberships: { create: { userId, role: 'OWNER' } },
    },
    select: boardSelect,
  });
}

/**
 * Lists the boards the caller belongs to.
 *
 * This query is IDOR-proof by construction: it starts from the caller's
 * memberships, so there is no id to tamper with and no way to widen the result
 * set. Compare with `board.findMany()` plus a filter — which is one forgotten
 * `where` away from returning everyone's boards.
 */
export async function listBoards(userId: string) {
  const memberships = await prisma.membership.findMany({
    where: { userId },
    orderBy: { board: { createdAt: 'desc' } },
    select: { role: true, board: { select: boardSelect } },
  });

  // The caller's own role travels with each board — the UI needs it to decide
  // whether to show destructive actions.
  return memberships.map(({ role, board }) => ({ ...board, role }));
}

/**
 * Full board contents. Safe to look up by id alone ONLY because
 * `requireBoardMember` has already proven the caller belongs to it — see
 * board.access.ts for why that guard cannot be bypassed.
 */
export async function getBoard(boardId: string) {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: {
      ...boardSelect,
      columns: {
        // Ordering is done by the database, not in JavaScript: the composite
        // index (board_id, position) makes this a sorted index read.
        //
        // createdAt is the tiebreaker. Positions are kept dense and unique by
        // the move/delete logic, but two rows created at the exact same moment
        // can briefly share one, and an unstable sort order would make the UI
        // flicker. The tiebreaker makes the result deterministic regardless.
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          title: true,
          position: true,
          cards: {
            orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
            select: { id: true, title: true, description: true, position: true },
          },
        },
      },
    },
  });

  // Reachable only in a narrow race: the board was deleted between the guard's
  // lookup and this one.
  if (!board) throw HttpError.notFound('Board not found');

  return board;
}

export function updateBoard(boardId: string, input: UpdateBoardInput) {
  return prisma.board.update({
    where: { id: boardId },
    data: { title: input.title },
    select: boardSelect,
  });
}

/** Columns, cards and memberships go with it — see onDelete: Cascade. */
export async function deleteBoard(boardId: string): Promise<void> {
  await prisma.board.delete({ where: { id: boardId } });
}
