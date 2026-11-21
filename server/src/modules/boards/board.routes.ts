import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth';
import { validateBody, validateParams } from '../../middleware/validate';
import { boardAnalyticsRoutes } from '../analytics/analytics.routes';
import { boardColumnRoutes } from '../columns/column.routes';
import { boardMemberRoutes } from '../members/member.routes';
import { requireBoardMember, requireBoardOwner } from './board.access';
import * as boardController from './board.controller';
import { boardIdParamSchema, createBoardSchema, updateBoardSchema } from './board.schema';

export const boardRoutes = Router();

boardRoutes.use(requireAuth);

boardRoutes.post('/', validateBody(createBoardSchema), boardController.create);
boardRoutes.get('/', boardController.list);

/**
 * Guards are mounted on this router, not on each route: everything under
 * /:boardId inherits the membership check, and a route can only narrow it
 * (requireBoardOwner), never widen it.
 */
const singleBoardRoutes = Router({ mergeParams: true });

singleBoardRoutes.use(validateParams(boardIdParamSchema));
singleBoardRoutes.use(requireBoardMember);

singleBoardRoutes.get('/', boardController.getOne);
singleBoardRoutes.patch(
  '/',
  requireBoardOwner,
  validateBody(updateBoardSchema),
  boardController.update,
);
singleBoardRoutes.delete('/', requireBoardOwner, boardController.remove);

singleBoardRoutes.use('/columns', boardColumnRoutes);
singleBoardRoutes.use('/members', boardMemberRoutes);
singleBoardRoutes.use('/analytics', boardAnalyticsRoutes);

boardRoutes.use('/:boardId', singleBoardRoutes);
