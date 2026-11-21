import type { Card, Column, Member } from './types';

/*
 * Mirror of server/src/realtime/events.ts. Duplicated rather than imported so
 * the two packages build independently; a shared package is worth it once
 * there is a third consumer.
 */

export interface ServerToClientEvents {
  'board:updated': (payload: { boardId: string; title: string }) => void;
  'board:deleted': (payload: { boardId: string }) => void;
  'board:access-revoked': (payload: { boardId: string }) => void;

  'member:added': (payload: { boardId: string; member: Member }) => void;
  'member:removed': (payload: { boardId: string; userId: string }) => void;

  'column:created': (payload: { boardId: string; column: Omit<Column, 'cards'> }) => void;
  'column:updated': (payload: { boardId: string; columnId: string; title: string }) => void;
  'column:deleted': (payload: { boardId: string; columnId: string }) => void;
  'columns:reordered': (payload: { boardId: string; columnIds: string[] }) => void;

  'card:created': (payload: { boardId: string; columnId: string; card: Card }) => void;
  'card:updated': (payload: { boardId: string; card: Card & { columnId: string } }) => void;
  'card:deleted': (payload: { boardId: string; cardId: string }) => void;
  'cards:moved': (payload: { boardId: string; columns: Column[] }) => void;
}

export type JoinResult = { ok: true; boardId: string } | { ok: false; error: string };

export interface ClientToServerEvents {
  'board:join': (boardId: string, ack: (result: JoinResult) => void) => void;
  'board:leave': (boardId: string) => void;
}
