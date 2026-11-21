import { Router } from 'express';
import { inviteRateLimit } from '../../middleware/rate-limit';
import { validateBody, validateParams } from '../../middleware/validate';
import { requireBoardOwner } from '../boards/board.access';
import { requireOwnerOrSelf } from './member.access';
import * as memberController from './member.controller';
import { inviteMemberSchema, memberParamsSchema } from './member.schema';

/** Mounted under /boards/:boardId, so requireBoardMember has already run. */
export const boardMemberRoutes = Router({ mergeParams: true });

boardMemberRoutes.get('/', memberController.list);
boardMemberRoutes.post(
  '/',
  requireBoardOwner,
  inviteRateLimit,
  validateBody(inviteMemberSchema),
  memberController.invite,
);
boardMemberRoutes.delete(
  '/:userId',
  validateParams(memberParamsSchema),
  requireOwnerOrSelf,
  memberController.remove,
);
