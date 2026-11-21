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
 * Creating needs a board, so it nests under /boards/:boardId and inherits its
 * guard. Existing columns are addressed by id alone, which is what a
 * drag-and-drop client has in hand.
 */
export const boardColumnRoutes = Router({ mergeParams: true });
boardColumnRoutes.post('/', validateBody(createColumnSchema), columnController.create);

export const columnRoutes = Router();
columnRoutes.use(requireAuth);

const singleColumnRoutes = Router({ mergeParams: true });
singleColumnRoutes.use(validateParams(columnIdParamSchema));
singleColumnRoutes.use(requireColumnAccess);

singleColumnRoutes.patch('/', validateBody(updateColumnSchema), columnController.update);
singleColumnRoutes.delete('/', columnController.remove);
singleColumnRoutes.patch('/move', validateBody(moveColumnSchema), columnController.move);

singleColumnRoutes.use('/cards', columnCardRoutes);

columnRoutes.use('/:columnId', singleColumnRoutes);
