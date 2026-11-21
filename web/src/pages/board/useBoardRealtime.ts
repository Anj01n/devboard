import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { queryKeys } from '../../api/query-keys';
import type { ServerToClientEvents } from '../../api/realtime-events';
import type { BoardDetail, Member } from '../../api/types';
import { getSocket, type AppSocket } from '../../lib/socket';
import * as cache from './board-cache';

export type RealtimeStatus = 'connecting' | 'live' | 'offline';

function subscribe<Event extends keyof ServerToClientEvents>(
  socket: AppSocket,
  event: Event,
  handler: ServerToClientEvents[Event],
): () => void {
  // Same ack-typing workaround as emitToBoard on the server.
  const bind = socket.on.bind(socket) as (event: Event, handler: unknown) => void;
  const unbind = socket.off.bind(socket) as (event: Event, handler: unknown) => void;

  bind(event, handler);
  return () => unbind(event, handler);
}

/**
 * Remote events go through the same pure board-cache functions as local edits,
 * so a change has one code path into the cache whoever made it.
 */
export function useBoardRealtime(boardId: string): RealtimeStatus {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<RealtimeStatus>('connecting');

  useEffect(() => {
    const socket = getSocket();
    const key = queryKeys.boards.detail(boardId);

    const membersKey = queryKeys.boards.members(boardId);

    // Analytics is derived on the server, so it is refetched rather than patched.
    const update = (change: (board: BoardDetail) => BoardDetail) => {
      queryClient.setQueryData<BoardDetail>(key, (board) => (board ? change(board) : board));
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.analytics(boardId) });
    };
    const updateMembers = (change: (members: Member[]) => Member[]) =>
      queryClient.setQueryData<Member[]>(membersKey, (members) =>
        members ? change(members) : members,
      );

    /**
     * Socket.IO replays nothing, so every (re)join refetches the board. That
     * includes the first join: the initial GET happens before the room is
     * entered, and changes in that gap would otherwise be missed.
     */
    const join = () => {
      socket.emit('board:join', boardId, (result) => setStatus(result.ok ? 'live' : 'offline'));
      void queryClient.invalidateQueries({ queryKey: key });
    };

    if (socket.connected) join();

    const unsubscribe = [
      subscribe(socket, 'board:updated', ({ title }) => update((board) => ({ ...board, title }))),
      subscribe(socket, 'board:deleted', () => {
        // The refetch fails with the usual 404 screen; no separate "gone" state.
        void queryClient.invalidateQueries({ queryKey: key });
        void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
      }),
      // Arrives through the user's own room, so it may name a different board.
      subscribe(socket, 'board:access-revoked', (payload) => {
        if (payload.boardId !== boardId) return;
        void queryClient.invalidateQueries({ queryKey: key });
        void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
      }),

      subscribe(socket, 'member:added', ({ member }) =>
        updateMembers((members) =>
          members.some((m) => m.userId === member.userId) ? members : [...members, member],
        ),
      ),
      subscribe(socket, 'member:removed', ({ userId }) =>
        updateMembers((members) => members.filter((m) => m.userId !== userId)),
      ),

      subscribe(socket, 'column:created', ({ column }) =>
        update((board) => cache.addColumn(board, column)),
      ),
      subscribe(socket, 'column:updated', ({ columnId, title }) =>
        update((board) => cache.renameColumn(board, columnId, title)),
      ),
      subscribe(socket, 'column:deleted', ({ columnId }) =>
        update((board) => cache.removeColumn(board, columnId)),
      ),
      subscribe(socket, 'columns:reordered', ({ columnIds }) =>
        update((board) => cache.applyColumnOrder(board, columnIds)),
      ),

      subscribe(socket, 'card:created', ({ columnId, card }) =>
        update((board) => cache.addCard(board, columnId, card)),
      ),
      subscribe(socket, 'card:updated', ({ card }) =>
        update((board) => cache.updateCard(board, card)),
      ),
      subscribe(socket, 'card:deleted', ({ cardId }) =>
        update((board) => cache.removeCard(board, cardId)),
      ),
      subscribe(socket, 'cards:moved', ({ columns }) =>
        update((board) => cache.replaceColumns(board, columns)),
      ),
    ];

    const onDisconnect = () => setStatus('offline');
    socket.on('connect', join);
    socket.on('disconnect', onDisconnect);

    return () => {
      // Without leaving, one socket keeps receiving every board its user ever opened.
      socket.emit('board:leave', boardId);
      socket.off('connect', join);
      socket.off('disconnect', onDisconnect);
      for (const off of unsubscribe) off();
    };
  }, [boardId, queryClient]);

  return status;
}
