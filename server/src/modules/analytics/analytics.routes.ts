import { Router } from 'express';
import * as analyticsController from './analytics.controller';

/** Mounted under /boards/:boardId, so requireBoardMember has already run. */
export const boardAnalyticsRoutes = Router({ mergeParams: true });

boardAnalyticsRoutes.get('/', analyticsController.get);
