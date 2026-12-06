import express, { type Express } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { captureSocketId } from './middleware/socket-id';
import { authRoutes } from './modules/auth/auth.routes';
import { boardRoutes } from './modules/boards/board.routes';
import { cardRoutes } from './modules/cards/card.routes';
import { columnRoutes } from './modules/columns/column.routes';

/** A factory, so tests can hand a fresh app to supertest without opening a port. */
export function createApp(): Express {
  const app = express();

  // Credentials (the refresh cookie) cannot be combined with a wildcard origin.
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(captureSocketId);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', uptime: process.uptime(), commit: env.RENDER_GIT_COMMIT ?? null });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/boards', boardRoutes);
  app.use('/api/columns', columnRoutes);
  app.use('/api/cards', cardRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
