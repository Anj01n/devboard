import type { RequestHandler } from 'express';
import { prisma } from '../../lib/prisma';
import { HttpError } from '../../lib/http-error';
import { readParam } from '../../lib/request-params';
import { getUserId } from '../../middleware/require-auth';

/**
 * A card is two relations away from the board that governs it:
 *
 *     card ──► column ──► board ──► membership
 *
 * The obvious implementation asks twice: load the card, then check whether the
 * caller belongs to card.column.board. That is worse than it looks, and not
 * mainly because of the extra round trip.
 *
 * Between those two queries the process is HOLDING another user's card. Every
 * early return, log line or error message written in that window is a leak
 * waiting to happen — `throw new Error(\`cannot move ${card.title}\`)` would ship
 * a stranger's data to the client, and nothing in the type system objects.
 *
 * So the membership condition goes INSIDE the where clause instead, which means:
 *
 *   - "no such card" and "not your card" collapse into the same empty result,
 *     so the 404-not-403 rule falls out for free with no second branch;
 *   - there is no moment where an unauthorized row exists in memory at all.
 *
 * One more subtlety, found by logging the SQL rather than assuming it. The
 * natural shape —
 *
 *     card.findFirst({ where: { id, column: { board: { memberships: ... } } },
 *                      select: { column: { select: { boardId: true } } } })
 *
 * — still costs TWO statements: Prisma resolves a nested relation `select` with
 * a follow-up query, so reading boardId through the relation adds a round trip
 * even though the authorization itself was already a single query.
 *
 * Inverting it fixes that. We ask for the COLUMN that owns this card, because
 * board_id is a plain scalar of `columns`: no relation has to be read back, and
 * the whole check — card exists, caller is a member, here is the board — is one
 * statement with two EXISTS subqueries.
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
      // The authorization predicate IS part of the query.
      board: { memberships: { some: { userId } } },
    },
    select: { boardId: true },
  });

  if (!scope) {
    next(HttpError.notFound('Card not found'));
    return;
  }

  // Kept for the handlers and, later, for the Socket.io room name.
  req.boardId = scope.boardId;
  next();
};
