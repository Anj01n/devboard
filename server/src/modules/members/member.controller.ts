import type { Request, Response } from 'express';
import { requireParam } from '../../lib/request-params';
import { emitToBoard, revokeBoardAccess } from '../../realtime/server';
import type { TypedRequest } from '../../types/http';
import { getBoardId } from '../boards/board.access';
import type { InviteMemberInput } from './member.schema';
import * as memberService from './member.service';

export async function list(req: Request, res: Response): Promise<void> {
  const members = await memberService.listMembers(getBoardId(req));
  res.json({ members });
}

export async function invite(req: TypedRequest<InviteMemberInput>, res: Response): Promise<void> {
  const boardId = getBoardId(req);
  const member = await memberService.addMember(boardId, req.body);

  emitToBoard(boardId, 'member:added', { boardId, member }, req.socketId);
  res.status(201).json({ member });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const boardId = getBoardId(req);
  const userId = requireParam(req, 'userId');
  await memberService.removeMember(boardId, userId);

  // Evicted before the broadcast, so the removed user does not receive it.
  revokeBoardAccess(boardId, userId);
  emitToBoard(boardId, 'member:removed', { boardId, userId }, req.socketId);
  res.status(204).send();
}
