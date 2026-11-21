import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth';
import { validateBody, validateParams } from '../../middleware/validate';
import { boardColumnRoutes } from '../columns/column.routes';
import { boardMemberRoutes } from '../members/member.routes';
import { requireBoardMember, requireBoardOwner } from './board.access';
import * as boardController from './board.controller';
import { boardIdParamSchema, createBoardSchema, updateBoardSchema } from './board.schema';

export const boardRoutes = Router();

// Nothing below this line is reachable without a valid access token.
boardRoutes.use(requireAuth);

// Collection routes — no board id, so nothing to authorize beyond "logged in".
// The service scopes the list to the caller's own memberships.
boardRoutes.post('/', validateBody(createBoardSchema), boardController.create);
boardRoutes.get('/', boardController.list);

/**
 * Everything addressing ONE board lives on its own router, and the access
 * guards are mounted on that router rather than on individual routes.
 *
 * This is the anti-IDOR design decision. Written the usual way —
 *
 *     boardRoutes.get('/:boardId', requireBoardMember, handler)
 *     boardRoutes.patch('/:boardId', requireBoardMember, handler)
 *
 * — the check is repeated per route, and the day someone adds a sixth route in
 * a hurry, it is one missing argument away from being world-readable. Here the
 * guard is a property of the branch: `mergeParams` passes :boardId down, and
 * every present and future route underneath inherits the check for free.
 *
 * Order is the contract: validate the id shape, prove membership, then the
 * handler. A route can only narrow this further (requireBoardOwner), never
 * widen it.
 */
const singleBoardRoutes = Router({ mergeParams: true });

singleBoardRoutes.use(validateParams(boardIdParamSchema));
singleBoardRoutes.use(requireBoardMember);

singleBoardRoutes.get('/', boardController.getOne);

// Renaming and deleting are owner-only. Members may work inside a board
// (columns and cards, next module) but not administer the board itself.
singleBoardRoutes.patch(
  '/',
  requireBoardOwner,
  validateBody(updateBoardSchema),
  boardController.update,
);
singleBoardRoutes.delete('/', requireBoardOwner, boardController.remove);

// Creating a column happens in the context of a board, so it nests here and
// inherits requireBoardMember. Members may add columns; only owners administer
// the board itself.
singleBoardRoutes.use('/columns', boardColumnRoutes);
singleBoardRoutes.use('/members', boardMemberRoutes);

boardRoutes.use('/:boardId', singleBoardRoutes);
