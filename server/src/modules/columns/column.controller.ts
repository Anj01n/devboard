import type { Request, Response } from 'express';
import { getScopedBoardId, requireParam } from '../../lib/request-params';
import { emitToBoard } from '../../realtime/server';
import type { TypedRequest } from '../../types/http';
import type { CreateColumnInput, MoveColumnInput, UpdateColumnInput } from './column.schema';
import * as columnService from './column.service';

/**
 * No handler here re-checks permissions: requireBoardMember (for the nested
 * create route) or requireColumnAccess (for everything under /:columnId) has
 * already run. The authorization decision stays in the access modules.
 *
 * Broadcasts happen here, not in services: only the request layer knows which
 * socket asked, and services stay free of transport concerns.
 */

export async function create(req: TypedRequest<CreateColumnInput>, res: Response): Promise<void> {
  const boardId = getScopedBoardId(req);
  const column = await columnService.createColumn(boardId, req.body);

  emitToBoard(boardId, 'column:created', { boardId, column }, req.socketId);
  res.status(201).json({ column });
}

export async function update(req: TypedRequest<UpdateColumnInput>, res: Response): Promise<void> {
  const boardId = getScopedBoardId(req);
  const column = await columnService.updateColumn(requireParam(req, 'columnId'), req.body);

  emitToBoard(
    boardId,
    'column:updated',
    { boardId, columnId: column.id, title: column.title },
    req.socketId,
  );
  res.json({ column });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const boardId = getScopedBoardId(req);
  const columnId = requireParam(req, 'columnId');
  await columnService.deleteColumn(columnId);

  emitToBoard(boardId, 'column:deleted', { boardId, columnId }, req.socketId);
  res.status(204).send();
}

export async function move(req: TypedRequest<MoveColumnInput>, res: Response): Promise<void> {
  const boardId = getScopedBoardId(req);
  const columns = await columnService.moveColumn(requireParam(req, 'columnId'), req.body);

  emitToBoard(
    boardId,
    'columns:reordered',
    { boardId, columnIds: columns.map((column) => column.id) },
    req.socketId,
  );
  res.json({ columns });
}
