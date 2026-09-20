import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth';
import { validateBody, validateParams } from '../../middleware/validate';
import { columnCardRoutes } from '../cards/card.routes';
import { requireColumnAccess } from './column.access';
import * as columnController from './column.controller';
import {
  columnIdParamSchema,
  createColumnSchema,
  moveColumnSchema,
  updateColumnSchema,
} from './column.schema';

/**
 * Mounted at /api/boards/:boardId/columns, inside the board's sub-router.
 *
 * Creating a column is a board-scoped act — it needs a board to belong to — so
 * it lives under the board and inherits requireBoardMember. Everything that
 * addresses an EXISTING column is reachable by column id alone, which is what
 * a drag-and-drop client actually has in hand.
 */
export const boardColumnRoutes = Router({ mergeParams: true });
boardColumnRoutes.post('/', validateBody(createColumnSchema), columnController.create);

/** Mounted at /api/columns. */
export const columnRoutes = Router();
columnRoutes.use(requireAuth);

const singleColumnRoutes = Router({ mergeParams: true });
singleColumnRoutes.use(validateParams(columnIdParamSchema));
singleColumnRoutes.use(requireColumnAccess);

singleColumnRoutes.patch('/', validateBody(updateColumnSchema), columnController.update);
singleColumnRoutes.delete('/', columnController.remove);
singleColumnRoutes.patch('/move', validateBody(moveColumnSchema), columnController.move);

// Card creation nests here, so it inherits the column access check for free.
singleColumnRoutes.use('/cards', columnCardRoutes);

columnRoutes.use('/:columnId', singleColumnRoutes);
