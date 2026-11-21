import { createServer } from 'node:http';
import { createApp } from './app';
import { env } from './config/env';
import { closeRealtimeServer, createRealtimeServer } from './realtime/server';

const app = createApp();

// REST and the websocket upgrade share one port, so Socket.IO needs the raw http server.
const server = createServer(app);
createRealtimeServer(server);

server.listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT} [${env.NODE_ENV}]`);
});

/**
 * Graceful shutdown: stop accepting new connections and let in-flight
 * requests finish before exiting. Without this, a container restart can
 * cut a request off mid-transaction.
 * Sockets are closed first, or server.close() waits on them forever.
 */
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    console.log(`\n${signal} received, shutting down...`);
    void closeRealtimeServer().then(() => server.close(() => process.exit(0)));
  });
}
