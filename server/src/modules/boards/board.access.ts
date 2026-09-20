import type { Request, RequestHandler } from 'express';
import { prisma } from '../../lib/prisma';
import { HttpError } from '../../lib/http-error';
import { getUserId } from '../../middleware/require-auth';

/**
 * ── This file is the anti-IDOR layer. ──────────────────────────────────────
 *
 * IDOR (Insecure Direct Object Reference) is the bug where an id arrives in the
 * URL and the handler fetches it without asking whether the caller may have it:
 *
 *     const board = await prisma.board.findUnique({ where: { id: req.params.boardId } });
 *
 * `requireAuth` does not prevent this. It answers "who are you?", and answers it
 * correctly — the token is valid. The unanswered question is "may you have THIS
 * object?". Those are two different checks, and only the second one stops a
 * logged-in user from walking other people's board ids.
 *
 * The guard below answers the second question, and the routes mount it on a
 * sub-router so that EVERY path under /:boardId passes through it. That is the
 * important part: the protection is structural. You cannot add a new
 * /:boardId/... route that forgets the check, because the check is not attached
 * to routes at all — it is attached to the branch they live on.
 */

/**
 * Loads the caller's membership of the board named in the URL.
 *
 * Note the 404 on a missing membership, not a 403. A 403 would say "this board
 * exists, you just cannot see it" — which is itself a leak: an attacker could
 * enumerate valid board ids by telling 403 and 404 apart. To a caller who is
 * not a member, a board they cannot access is indistinguishable from a board
 * that does not exist.
 */
/**
 * Express types a route parameter as `string | string[]`, because a pattern can
 * capture more than one value. `:boardId` never does, but the type system
 * cannot know that — so it is narrowed here once instead of being cast at every
 * call site.
 */
function readBoardId(req: Request): string | undefined {
  const value = req.params['boardId'];
  return typeof value === 'string' ? value : undefined;
}

/**
 * Reads the board id the route matched. Throws if called outside a /:boardId
 * route — the same "loud failure over silent undefined" rule as getUserId().
 */
export function getBoardId(req: Request): string {
  const boardId = readBoardId(req);
  if (!boardId) {
    throw new Error('getBoardId() called on a route without a :boardId parameter');
  }
  return boardId;
}

export const requireBoardMember: RequestHandler = async (req, _res, next) => {
  const userId = getUserId(req);
  const boardId = readBoardId(req);

  if (!boardId) {
    next(HttpError.notFound('Board not found'));
    return;
  }

  // Hits the UNIQUE(board_id, user_id) index — one indexed lookup, not a scan.
  const membership = await prisma.membership.findUnique({
    where: { boardId_userId: { boardId, userId } },
    select: { role: true },
  });

  if (!membership) {
    next(HttpError.notFound('Board not found'));
    return;
  }

  req.boardRole = membership.role;
  next();
};

/**
 * Narrower gate for board-level administration: renaming and deleting.
 *
 * Here a 403 IS correct. `requireBoardMember` has already run, so the caller is
 * a proven member — they know the board exists. Telling them they are not the
 * owner reveals nothing they did not already have.
 */
export const requireBoardOwner: RequestHandler = (req, _res, next) => {
  if (req.boardRole !== 'OWNER') {
    next(HttpError.forbidden('Only the board owner can do this'));
    return;
  }
  next();
};

/** Reads the role the guard attached; throws if the guard was never mounted. */
export function getBoardRole(req: Request): 'OWNER' | 'MEMBER' {
  if (!req.boardRole) {
    throw new Error('getBoardRole() called on a route without the requireBoardMember guard');
  }
  return req.boardRole;
}
