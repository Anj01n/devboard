import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '../api/realtime-events';
import { API_URL } from '../config';
import { getAccessToken } from './access-token';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

type ConnectError = Error & { data?: { code?: string } };

let socket: AppSocket | null = null;
let recoverSession: (() => Promise<boolean>) | null = null;

function create(): AppSocket {
  // io('') would resolve to "https://", so the same-origin case passes the page's origin.
  const instance: AppSocket = io(API_URL || window.location.origin, {
    autoConnect: false,
    // A function, so every reconnect sends the current token, not the one from page load.
    auth: (cb: (data: Record<string, unknown>) => void) => cb({ token: getAccessToken() }),
    reconnectionDelay: 500,
    reconnectionDelayMax: 5_000,
  });

  // The server drops the socket when its access token expires, and Socket.IO
  // never reconnects on its own after a server-side disconnect.
  instance.on('disconnect', (reason) => {
    if (reason === 'io server disconnect') instance.connect();
  });

  // `active` is false only when the server refused the handshake; transport
  // failures are retried by Socket.IO itself.
  instance.on('connect_error', (error: ConnectError) => {
    if (instance.active || error.data?.code !== 'unauthorized') return;

    void recoverSession?.().then((recovered) => {
      if (recovered) instance.connect();
    });
  });

  return instance;
}

export function getSocket(): AppSocket {
  socket ??= create();
  return socket;
}

export const getSocketId = (): string | undefined => socket?.id;

export function connectSocket(onUnauthorized: () => Promise<boolean>): void {
  recoverSession = onUnauthorized;
  const instance = getSocket();
  if (!instance.connected) instance.connect();
}

export function disconnectSocket(): void {
  recoverSession = null;
  socket?.disconnect();
}
