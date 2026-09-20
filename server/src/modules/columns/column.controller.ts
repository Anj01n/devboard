import type { Request, Response } from 'express';
import { getScopedBoardId, requireParam } from '../../lib/request-params';
import type { TypedRequest } from '../../types/http';
import type { CreateColumnInput, MoveColumnInput, UpdateColumnInput } from './column.schema';
import * as columnService from './column.service';

/**
 * No handler here re-checks permissions: requireBoardMember (for the nested
 * create route) or requireColumnAccess (for everything under /:columnId) has
 * already run. The authorization decision stays in the access modules.
 */

export async function create(req: TypedRequest<CreateColumnInput>, res: Response): Promise<void> {
  const column = await columnService.createColumn(getScopedBoardId(req), req.body);
  res.status(201).json({ column });
}

export async function update(req: TypedRequest<UpdateColumnInput>, res: Response): Promise<void> {
  const column = await columnService.updateColumn(requireParam(req, 'columnId'), req.body);
  res.json({ column });
}

export async function remove(req: Request, res: Response): Promise<void> {
  await columnService.deleteColumn(requireParam(req, 'columnId'));
  res.status(204).send();
}

export async function move(req: TypedRequest<MoveColumnInput>, res: Response): Promise<void> {
  const columns = await columnService.moveColumn(requireParam(req, 'columnId'), req.body);
  res.json({ columns });
}
