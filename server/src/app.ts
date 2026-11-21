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

/**
 * The Express app is built by a factory instead of being a module-level
 * singleton. Tests can then create a fresh app per suite and hand it to
 * supertest without ever opening a TCP port.
 */
export function createApp(): Express {
  const app = express();

  /**
   * `credentials: true` is what allows the browser to send and store the
   * refresh cookie on a cross-origin request. It also forces an exact origin:
   * the spec forbids pairing credentials with `Access-Control-Allow-Origin: *`,
   * and a browser will reject such a response outright. Hence a single known
   * origin from the config rather than a wildcard.
   */
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));

  app.use(express.json({ limit: '100kb' }));
  // Populates req.cookies — the refresh token is read from there, never from
  // the request body.
  app.use(cookieParser());
  app.use(captureSocketId);

  // Liveness probe — used by Docker/Render health checks.
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', uptime: process.uptime() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/boards', boardRoutes);
  app.use('/api/columns', columnRoutes);
  app.use('/api/cards', cardRoutes);

  // Order matters: 404 first, then the error handler last of all.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
