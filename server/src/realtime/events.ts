/*
 * The realtime contract. Socket.IO takes these as generics, so a misspelled
 * event or a wrongly shaped payload is a compile error rather than a message
 * nobody receives. Payloads carry authoritative server data, not "go refetch".
 *
 * Mirrored in web/src/api/realtime-events.ts — change both together.
 */

export interface CardDto {
  id: string;
  title: string;
  description: string | null;
  position: number;
}

export interface ColumnDto {
  id: string;
  title: string;
  position: number;
}

export interface ColumnWithCardsDto extends ColumnDto {
  cards: CardDto[];
}

export interface MemberDto {
  userId: string;
  name: string;
  email: string;
  role: 'OWNER' | 'MEMBER';
  joinedAt: Date;
}

export interface ServerToClientEvents {
  'board:updated': (payload: { boardId: string; title: string }) => void;
  'board:deleted': (payload: { boardId: string }) => void;
  /** Sent to the removed user's own room, after their sockets left the board room. */
  'board:access-revoked': (payload: { boardId: string }) => void;

  'member:added': (payload: { boardId: string; member: MemberDto }) => void;
  'member:removed': (payload: { boardId: string; userId: string }) => void;

  'column:created': (payload: { boardId: string; column: ColumnDto }) => void;
  'column:updated': (payload: { boardId: string; columnId: string; title: string }) => void;
  'column:deleted': (payload: { boardId: string; columnId: string }) => void;
  'columns:reordered': (payload: { boardId: string; columnIds: string[] }) => void;

  'card:created': (payload: { boardId: string; columnId: string; card: CardDto }) => void;
  'card:updated': (payload: { boardId: string; card: CardDto & { columnId: string } }) => void;
  'card:deleted': (payload: { boardId: string; cardId: string }) => void;
  /** Every column the move touched, in full. */
  'cards:moved': (payload: { boardId: string; columns: ColumnWithCardsDto[] }) => void;
}

export type JoinResult = { ok: true; boardId: string } | { ok: false; error: string };

export interface ClientToServerEvents {
  'board:join': (boardId: string, ack: (result: JoinResult) => void) => void;
  'board:leave': (boardId: string) => void;
}

export interface SocketData {
  userId: string;
  expiresAt?: Date;
}

export const boardRoom = (boardId: string) => `board:${boardId}`;

/** Every socket of one user, across tabs and devices. */
export const userRoom = (userId: string) => `user:${userId}`;
