import type { RequestHandler } from 'express';
import { prisma } from '../../lib/prisma';
import { HttpError } from '../../lib/http-error';
import { readParam } from '../../lib/request-params';
import { getUserId } from '../../middleware/require-auth';

/**
 * Membership is part of the WHERE clause, not a second query after loading the
 * card: "missing" and "not yours" become the same 404, and another user's card
 * is never held in memory.
 *
 * It queries the owning column rather than the card because board_id is a
 * scalar there. Selecting it through card.column makes Prisma issue a second
 * statement (seen in the SQL log); this way it is one.
 */
export const requireCardAccess: RequestHandler = async (req, _res, next) => {
  const userId = getUserId(req);
  const cardId = readParam(req, 'cardId');

  if (!cardId) {
    next(HttpError.notFound('Card not found'));
    return;
  }

  const scope = await prisma.column.findFirst({
    where: {
      cards: { some: { id: cardId } },
      board: { memberships: { some: { userId } } },
    },
    select: { boardId: true },
  });

  if (!scope) {
    next(HttpError.notFound('Card not found'));
    return;
  }

  req.boardId = scope.boardId;
  next();
};
