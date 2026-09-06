import { createApp } from './app';
import { env } from './config/env';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT} [${env.NODE_ENV}]`);
});

/**
 * Graceful shutdown: stop accepting new connections and let in-flight
 * requests finish before exiting. Without this, a container restart can
 * cut a request off mid-transaction.
 */
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    console.log(`\n${signal} received, shutting down...`);
    server.close(() => process.exit(0));
  });
}
