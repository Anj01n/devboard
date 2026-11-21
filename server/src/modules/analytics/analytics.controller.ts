import type { Request, Response } from 'express';
import { getBoardId } from '../boards/board.access';
import * as analyticsService from './analytics.service';

export async function get(req: Request, res: Response): Promise<void> {
  const analytics = await analyticsService.getBoardAnalytics(getBoardId(req));
  res.json({ analytics });
}
