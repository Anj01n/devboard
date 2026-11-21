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

// In-flight requests finish before exit. Sockets close first, or server.close() waits forever.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    console.log(`\n${signal} received, shutting down...`);
    void closeRealtimeServer().then(() => server.close(() => process.exit(0)));
  });
}
