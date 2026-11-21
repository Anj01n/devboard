import type { Request, Response } from 'express';
import { getScopedBoardId, requireParam } from '../../lib/request-params';
import { emitToBoard } from '../../realtime/server';
import type { TypedRequest } from '../../types/http';
import type { CreateCardInput, MoveCardInput, UpdateCardInput } from './card.schema';
import * as cardService from './card.service';

export async function create(req: TypedRequest<CreateCardInput>, res: Response): Promise<void> {
  // requireColumnAccess has already proved the caller may write to this column.
  const boardId = getScopedBoardId(req);
  const columnId = requireParam(req, 'columnId');
  const card = await cardService.createCard(columnId, req.body);

  emitToBoard(boardId, 'card:created', { boardId, columnId, card }, req.socketId);
  res.status(201).json({ card });
}

export async function update(req: TypedRequest<UpdateCardInput>, res: Response): Promise<void> {
  const boardId = getScopedBoardId(req);
  const card = await cardService.updateCard(requireParam(req, 'cardId'), req.body);

  emitToBoard(boardId, 'card:updated', { boardId, card }, req.socketId);
  res.json({ card });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const boardId = getScopedBoardId(req);
  const cardId = requireParam(req, 'cardId');
  await cardService.deleteCard(cardId);

  emitToBoard(boardId, 'card:deleted', { boardId, cardId }, req.socketId);
  res.status(204).send();
}

export async function move(req: TypedRequest<MoveCardInput>, res: Response): Promise<void> {
  // The board id comes from the guard, NOT from the body — it is what confines
  // the destination column to a board the caller can actually reach.
  const boardId = getScopedBoardId(req);
  const columns = await cardService.moveCard(requireParam(req, 'cardId'), boardId, req.body);

  emitToBoard(boardId, 'cards:moved', { boardId, columns }, req.socketId);
  res.json({ columns });
}
