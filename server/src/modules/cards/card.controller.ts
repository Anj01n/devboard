import type { Request, Response } from 'express';
import { getScopedBoardId, requireParam } from '../../lib/request-params';
import type { TypedRequest } from '../../types/http';
import type { CreateCardInput, MoveCardInput, UpdateCardInput } from './card.schema';
import * as cardService from './card.service';

export async function create(req: TypedRequest<CreateCardInput>, res: Response): Promise<void> {
  // Mounted under /columns/:columnId/cards, so requireColumnAccess already
  // proved the caller may write to this column.
  const card = await cardService.createCard(requireParam(req, 'columnId'), req.body);
  res.status(201).json({ card });
}

export async function update(req: TypedRequest<UpdateCardInput>, res: Response): Promise<void> {
  const card = await cardService.updateCard(requireParam(req, 'cardId'), req.body);
  res.json({ card });
}

export async function remove(req: Request, res: Response): Promise<void> {
  await cardService.deleteCard(requireParam(req, 'cardId'));
  res.status(204).send();
}

export async function move(req: TypedRequest<MoveCardInput>, res: Response): Promise<void> {
  // The board id comes from the guard, NOT from the body — it is what confines
  // the destination column to a board the caller can actually reach.
  const columns = await cardService.moveCard(
    requireParam(req, 'cardId'),
    getScopedBoardId(req),
    req.body,
  );
  res.json({ columns });
}
