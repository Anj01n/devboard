import express, { type Express } from 'express';
import cors from 'cors';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error-handler';

/**
 * The Express app is built by a factory instead of being a module-level
 * singleton. Tests can then create a fresh app per suite and hand it to
 * supertest without ever opening a TCP port.
 */
export function createApp(): Express {
  const app = express();

  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));

  // Liveness probe — used by Docker/Render health checks and by us right now
  // to confirm the server actually boots.
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', uptime: process.uptime() });
  });

  // Feature routes get mounted here (auth, boards, columns, cards, members).

  // Order matters: 404 first, then the error handler last of all.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
