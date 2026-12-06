import express, { type Express } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { securityHeaders } from './middleware/security-headers';
import { serveWebApp } from './middleware/serve-web-app';
import { captureSocketId } from './middleware/socket-id';
import { authRoutes } from './modules/auth/auth.routes';
import { boardRoutes } from './modules/boards/board.routes';
import { cardRoutes } from './modules/cards/card.routes';
import { columnRoutes } from './modules/columns/column.routes';

export interface AppOptions {
  /** Built frontend to serve from this origin (production). Unset in dev, where Vite serves it. */
  webDistDir?: string | undefined;
}

/** A factory, so tests can hand a fresh app to supertest without opening a port. */
export function createApp({ webDistDir = env.WEB_DIST_DIR }: AppOptions = {}): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);

  // Only dev is cross-origin (Vite on :5173). Credentials rule out a wildcard origin.
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(captureSocketId);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', uptime: process.uptime(), commit: env.GIT_COMMIT || null });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/boards', boardRoutes);
  app.use('/api/columns', columnRoutes);
  app.use('/api/cards', cardRoutes);

  if (webDistDir) app.use(serveWebApp(webDistDir));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
