import type { Request, RequestHandler } from 'express';
import { prisma } from '../../lib/prisma';
import { HttpError } from '../../lib/http-error';
import { readParam, requireParam } from '../../lib/request-params';
import { getUserId } from '../../middleware/require-auth';

/*
 * The anti-IDOR layer. requireAuth answers "who are you"; this answers "may
 * you have THIS board". The guard is mounted on the /:boardId router rather
 * than on routes, so a new route under it cannot forget the check.
 */

export function getBoardId(req: Request): string {
  return requireParam(req, 'boardId');
}

/**
 * 404, not 403, for a non-member: a 403 would confirm the board exists and let
 * an attacker enumerate valid ids.
 */
export const requireBoardMember: RequestHandler = async (req, _res, next) => {
  const userId = getUserId(req);
  const boardId = readParam(req, 'boardId');

  if (!boardId) {
    next(HttpError.notFound('Board not found'));
    return;
  }

  const membership = await prisma.membership.findUnique({
    where: { boardId_userId: { boardId, userId } },
    select: { role: true },
  });

  if (!membership) {
    next(HttpError.notFound('Board not found'));
    return;
  }

  req.boardRole = membership.role;
  req.boardId = boardId;
  next();
};

/** A 403 is fine here: the caller is a proven member and knows the board exists. */
export const requireBoardOwner: RequestHandler = (req, _res, next) => {
  if (req.boardRole !== 'OWNER') {
    next(HttpError.forbidden('Only the board owner can do this'));
    return;
  }
  next();
};

export function getBoardRole(req: Request): 'OWNER' | 'MEMBER' {
  if (!req.boardRole) {
    throw new Error('getBoardRole() called on a route without the requireBoardMember guard');
  }
  return req.boardRole;
}
