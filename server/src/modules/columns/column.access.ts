import type { RequestHandler } from 'express';
import { prisma } from '../../lib/prisma';
import { HttpError } from '../../lib/http-error';
import { readParam } from '../../lib/request-params';
import { getUserId } from '../../middleware/require-auth';

/** One query from column through board to membership; see card.access.ts. */
export const requireColumnAccess: RequestHandler = async (req, _res, next) => {
  const userId = getUserId(req);
  const columnId = readParam(req, 'columnId');

  if (!columnId) {
    next(HttpError.notFound('Column not found'));
    return;
  }

  const column = await prisma.column.findFirst({
    where: {
      id: columnId,
      board: { memberships: { some: { userId } } },
    },
    select: { id: true, boardId: true },
  });

  if (!column) {
    next(HttpError.notFound('Column not found'));
    return;
  }

  req.boardId = column.boardId;
  next();
};
