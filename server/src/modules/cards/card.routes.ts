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

/** Nested under /columns/:columnId, so requireColumnAccess has already run. */
export const columnCardRoutes = Router({ mergeParams: true });
columnCardRoutes.post('/', validateBody(createCardSchema), cardController.create);

export const cardRoutes = Router();
cardRoutes.use(requireAuth);

const singleCardRoutes = Router({ mergeParams: true });
singleCardRoutes.use(validateParams(cardIdParamSchema));
singleCardRoutes.use(requireCardAccess);

singleCardRoutes.patch('/', validateBody(updateCardSchema), cardController.update);
singleCardRoutes.delete('/', cardController.remove);
singleCardRoutes.patch('/move', validateBody(moveCardSchema), cardController.move);

cardRoutes.use('/:cardId', singleCardRoutes);
