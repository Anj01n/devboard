import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth';
import { validateBody, validateParams } from '../../middleware/validate';
import { requireCardAccess } from './card.access';
import * as cardController from './card.controller';
import {
  cardIdParamSchema,
  createCardSchema,
  moveCardSchema,
  updateCardSchema,
} from './card.schema';

/**
 * Mounted at /api/columns/:columnId/cards, inside the column's own sub-router —
 * so requireColumnAccess has already run and creation needs no guard of its own.
 */
export const columnCardRoutes = Router({ mergeParams: true });
columnCardRoutes.post('/', validateBody(createCardSchema), cardController.create);

/** Mounted at /api/cards. */
export const cardRoutes = Router();
cardRoutes.use(requireAuth);

// Same structural rule as boards: the guard belongs to the branch, not to the
// individual routes, so a future /:cardId/... route cannot skip it.
const singleCardRoutes = Router({ mergeParams: true });
singleCardRoutes.use(validateParams(cardIdParamSchema));
singleCardRoutes.use(requireCardAccess);

singleCardRoutes.patch('/', validateBody(updateCardSchema), cardController.update);
singleCardRoutes.delete('/', cardController.remove);
singleCardRoutes.patch('/move', validateBody(moveCardSchema), cardController.move);

cardRoutes.use('/:cardId', singleCardRoutes);
