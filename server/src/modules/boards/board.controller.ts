import type { Request, Response } from 'express';
import { getUserId } from '../../middleware/require-auth';
import { emitToBoard } from '../../realtime/server';
import type { TypedRequest } from '../../types/http';
import { getBoardId, getBoardRole } from './board.access';
import type { CreateBoardInput, UpdateBoardInput } from './board.schema';
import * as boardService from './board.service';

/**
 * Thin by design: read the request, call the service, shape the response.
 * Note that no handler below re-checks permissions — by the time any of the
 * /:boardId handlers runs, requireBoardMember has already proven access. The
 * authorization decision lives in exactly one place (board.access.ts), which is
 * what makes it auditable.
 */

export async function create(req: TypedRequest<CreateBoardInput>, res: Response): Promise<void> {
  const board = await boardService.createBoard(getUserId(req), req.body);
  res.status(201).json({ board: { ...board, role: 'OWNER' } });
}

export async function list(req: Request, res: Response): Promise<void> {
  const boards = await boardService.listBoards(getUserId(req));
  res.json({ boards });
}

export async function getOne(req: Request, res: Response): Promise<void> {
  const board = await boardService.getBoard(getBoardId(req));
  res.json({ board: { ...board, role: getBoardRole(req) } });
}

export async function update(req: TypedRequest<UpdateBoardInput>, res: Response): Promise<void> {
  const board = await boardService.updateBoard(getBoardId(req), req.body);

  emitToBoard(board.id, 'board:updated', { boardId: board.id, title: board.title }, req.socketId);
  res.json({ board: { ...board, role: getBoardRole(req) } });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const boardId = getBoardId(req);
  await boardService.deleteBoard(boardId);

  emitToBoard(boardId, 'board:deleted', { boardId }, req.socketId);
  res.status(204).send();
}
