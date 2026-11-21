import type { RequestHandler } from 'express';
import { HttpError } from '../../lib/http-error';
import { requireParam } from '../../lib/request-params';
import { getUserId } from '../../middleware/require-auth';
import { getBoardRole } from '../boards/board.access';

/** Owners remove anyone; a member may only remove themselves, which is leaving. */
export const requireOwnerOrSelf: RequestHandler = (req, _res, next) => {
  const isSelf = requireParam(req, 'userId') === getUserId(req);
  if (getBoardRole(req) === 'OWNER' || isSelf) {
    next();
    return;
  }
  next(HttpError.forbidden('Only the board owner can remove other members'));
};
