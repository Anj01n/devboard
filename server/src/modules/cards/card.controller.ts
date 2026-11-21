import type { Request, Response } from 'express';
import { getScopedBoardId, requireParam } from '../../lib/request-params';
import { getUserId } from '../../middleware/require-auth';
import { emitToBoard } from '../../realtime/server';
import type { TypedRequest } from '../../types/http';
import type { ActivityContext } from '../activity/activity.service';
import type { CreateCardInput, MoveCardInput, UpdateCardInput } from './card.schema';
import * as cardService from './card.service';

// The board comes from the access guard, never from the body.
const activityContext = (req: Request): ActivityContext => ({
  boardId: getScopedBoardId(req),
  actorId: getUserId(req),
});

export async function create(req: TypedRequest<CreateCardInput>, res: Response): Promise<void> {
  const ctx = activityContext(req);
  const columnId = requireParam(req, 'columnId');
  const card = await cardService.createCard(columnId, req.body, ctx);

  emitToBoard(ctx.boardId, 'card:created', { boardId: ctx.boardId, columnId, card }, req.socketId);
  res.status(201).json({ card });
}

export async function update(req: TypedRequest<UpdateCardInput>, res: Response): Promise<void> {
  const ctx = activityContext(req);
  const card = await cardService.updateCard(requireParam(req, 'cardId'), req.body, ctx);

  emitToBoard(ctx.boardId, 'card:updated', { boardId: ctx.boardId, card }, req.socketId);
  res.json({ card });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const ctx = activityContext(req);
  const cardId = requireParam(req, 'cardId');
  await cardService.deleteCard(cardId, ctx);

  emitToBoard(ctx.boardId, 'card:deleted', { boardId: ctx.boardId, cardId }, req.socketId);
  res.status(204).send();
}

export async function move(req: TypedRequest<MoveCardInput>, res: Response): Promise<void> {
  const ctx = activityContext(req);
  const columns = await cardService.moveCard(requireParam(req, 'cardId'), req.body, ctx);

  emitToBoard(ctx.boardId, 'cards:moved', { boardId: ctx.boardId, columns }, req.socketId);
  res.json({ columns });
}
