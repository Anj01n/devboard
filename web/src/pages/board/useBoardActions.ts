import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { boardsApi } from '../../api/boards';
import { cardsApi, type CardPatch } from '../../api/cards';
import { columnsApi } from '../../api/columns';
import { queryKeys } from '../../api/query-keys';
import type { BoardDetail } from '../../api/types';
import * as cache from './board-cache';

/**
 * The server's response is folded into the cache instead of refetching. Plain
 * async functions, not mutations, so each button owns its pending and error state.
 */
export function useBoardActions(boardId: string) {
  const queryClient = useQueryClient();

  return useMemo(() => {
    const key = queryKeys.boards.detail(boardId);
    const update = (fn: (board: BoardDetail) => BoardDetail) =>
      queryClient.setQueryData<BoardDetail>(key, (board) => (board ? fn(board) : board));

    return {
      key,

      renameBoard: async (title: string) => {
        const board = await boardsApi.rename(boardId, title);
        update((current) => ({ ...current, title: board.title }));
        void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
      },

      deleteBoard: async () => {
        await boardsApi.remove(boardId);
        queryClient.removeQueries({ queryKey: key });
        void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
      },

      createColumn: async (title: string) => {
        const column = await columnsApi.create(boardId, title);
        update((board) => cache.addColumn(board, column));
      },

      renameColumn: async (columnId: string, title: string) => {
        await columnsApi.rename(columnId, title);
        update((board) => cache.renameColumn(board, columnId, title));
      },

      deleteColumn: async (columnId: string) => {
        await columnsApi.remove(columnId);
        update((board) => cache.removeColumn(board, columnId));
      },

      createCard: async (columnId: string, title: string) => {
        const card = await cardsApi.create(columnId, { title });
        update((board) => cache.addCard(board, columnId, card));
      },

      updateCard: async (cardId: string, patch: CardPatch) => {
        const card = await cardsApi.update(cardId, patch);
        update((board) => cache.updateCard(board, card));
      },

      deleteCard: async (cardId: string) => {
        await cardsApi.remove(cardId);
        update((board) => cache.removeCard(board, cardId));
      },
    };
  }, [boardId, queryClient]);
}

export type BoardActions = ReturnType<typeof useBoardActions>;
