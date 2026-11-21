import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { accessTokenExpiry, verifyAccessToken } from '../lib/tokens';
import {
  boardRoom,
  type ClientToServerEvents,
  type JoinResult,
  type ServerToClientEvents,
  type SocketData,
  userRoom,
} from './events';

/*
 * Authorization mirrors the REST API in two layers: the handshake verifies the
 * access token (same function as requireAuth), and joining a room checks
 * membership (same lookup as requireBoardMember). Board data only ever goes to
 * a board room, so "cannot join the room" is the whole of "cannot listen to the
 * board". A user's own room carries access notices, never board contents.
 */

type IoServer = Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>;
type BoardSocket = Socket<ClientToServerEvents, ServerToClientEvents, never, SocketData>;

const boardIdSchema = z.uuid();

let io: IoServer | null = null;

/** `data.code` lets the client tell "refresh and retry" from other failures. */
const unauthorized = (message: string) =>
  Object.assign(new Error(message), { data: { code: 'unauthorized' } });

/**
 * A connection outlives its 15-minute token, so it is dropped at expiry and the
 * client reconnects with a fresh one. Re-authenticating in place would avoid
 * the drop but needs its own protocol.
 */
function disconnectWhenTokenExpires(socket: BoardSocket, expiresAt: Date) {
  const timer = setTimeout(
    () => socket.disconnect(true),
    Math.max(expiresAt.getTime() - Date.now(), 0),
  );
  socket.on('disconnect', () => clearTimeout(timer));
}

const isMember = async (boardId: string, userId: string) =>
  (await prisma.membership.count({ where: { boardId, userId } })) > 0;

// Same wording as the REST 404: a foreign board looks like a missing one.
const notFound: JoinResult = { ok: false, error: 'Board not found' };

async function joinBoard(socket: BoardSocket, boardId: unknown): Promise<JoinResult> {
  const parsed = boardIdSchema.safeParse(boardId);
  if (!parsed.success) return { ok: false, error: 'Invalid board id' };

  const id = parsed.data;
  const { userId } = socket.data;
  if (!(await isMember(id, userId))) return notFound;

  await socket.join(boardRoom(id));

  // A removal that lands between the check and the join evicts nobody, because
  // the socket is not in the room yet. Checking again closes that window.
  if (!(await isMember(id, userId))) {
    await socket.leave(boardRoom(id));
    return notFound;
  }
  return { ok: true, boardId: id };
}

export function createRealtimeServer(httpServer: HttpServer): IoServer {
  const server: IoServer = new Server(httpServer, {
    cors: { origin: env.CLIENT_ORIGIN, credentials: true },
  });

  // The token travels in `auth`, not the query string, which ends up in access logs.
  server.use((socket, next) => {
    const token: unknown = socket.handshake.auth['token'];
    if (typeof token !== 'string') {
      next(unauthorized('Missing access token'));
      return;
    }

    const userId = verifyAccessToken(token);
    if (!userId) {
      next(unauthorized('Invalid or expired access token'));
      return;
    }

    socket.data.userId = userId;
    const expiresAt = accessTokenExpiry(token);
    if (expiresAt) socket.data.expiresAt = expiresAt;
    next();
  });

  server.on('connection', (socket) => {
    if (socket.data.expiresAt) disconnectWhenTokenExpires(socket, socket.data.expiresAt);
    void socket.join(userRoom(socket.data.userId));

    socket.on('board:join', (boardId, ack) => {
      joinBoard(socket, boardId).then(ack, () => ack({ ok: false, error: 'Join failed' }));
    });

    socket.on('board:leave', (boardId) => {
      void socket.leave(boardRoom(boardId));
    });
  });

  io = server;
  return server;
}

/**
 * Takes every socket of the user out of the board room at once. Addressing them
 * through the user's room needs no lookup and works across instances with a
 * shared adapter.
 */
export function revokeBoardAccess(boardId: string, userId: string): void {
  if (!io) return;
  io.in(userRoom(userId)).socketsLeave(boardRoom(boardId));
  io.to(userRoom(userId)).emit('board:access-revoked', { boardId });
}

export async function closeRealtimeServer(): Promise<void> {
  if (!io) return;
  await io.close();
  io = null;
}

/**
 * `exceptSocketId` comes from a client header. That is safe because it can only
 * remove a recipient, never add one: the worst a member can do with it is keep
 * another member's view stale until the next refetch.
 */
export function emitToBoard<Event extends keyof ServerToClientEvents>(
  boardId: string,
  event: Event,
  payload: Parameters<ServerToClientEvents[Event]>[0],
  exceptSocketId?: string,
): void {
  if (!io) return;

  const room = io.to(boardRoom(boardId));
  const target = exceptSocketId ? room.except(exceptSocketId) : room;

  // Socket.IO's ack-aware emit typings defeat inference through a generic
  // wrapper; none of our events take an ack, so the signature above is exact.
  (target.emit as (event: Event, payload: Parameters<ServerToClientEvents[Event]>[0]) => void)(
    event,
    payload,
  );
}
