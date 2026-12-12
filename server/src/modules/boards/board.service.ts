import { prisma } from '../../lib/prisma';
import { HttpError } from '../../lib/http-error';
import type { CreateBoardInput, UpdateBoardInput } from './board.schema';

// An explicit select, so a field added to the model later does not leak into the API.
const boardSelect = {
  id: true,
  title: true,
  ownerId: true,
  createdAt: true,
  updatedAt: true,
} as const;

const TEMPLATE_COLUMNS: Record<CreateBoardInput['template'], string[]> = {
  kanban: ['To do', 'In progress', 'Done'],
  empty: [],
};

/**
 * The creator also gets an OWNER membership, so every access check is the same
 * single lookup in one table. Prisma runs a nested create in one transaction:
 * the board appears with its membership and all its columns, or not at all.
 */
export function createBoard(userId: string, input: CreateBoardInput) {
  return prisma.board.create({
    data: {
      title: input.title,
      ownerId: userId,
      memberships: { create: { userId, role: 'OWNER' } },
      columns: {
        create: TEMPLATE_COLUMNS[input.template].map((title, position) => ({ title, position })),
      },
    },
    select: boardSelect,
  });
}

/** Starts from the caller's memberships, so there is no id to tamper with. */
export async function listBoards(userId: string) {
  const memberships = await prisma.membership.findMany({
    where: { userId },
    orderBy: { board: { createdAt: 'desc' } },
    select: { role: true, board: { select: boardSelect } },
  });

  return memberships.map(({ role, board }) => ({ ...board, role }));
}

/** Looked up by id alone only because requireBoardMember has already run. */
export async function getBoard(boardId: string) {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: {
      ...boardSelect,
      columns: {
        // createdAt breaks ties so the order is deterministic and the UI never flickers.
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

  // Only reachable if the board was deleted between the guard and this query.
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

export async function deleteBoard(boardId: string): Promise<void> {
  await prisma.board.delete({ where: { id: boardId } });
}
