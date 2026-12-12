import { apiFetch } from './client';
import type { BoardDetail, BoardSummary, BoardTemplate } from './types';

export interface CreateBoardInput {
  title: string;
  /** The server starts a board with the Kanban columns unless told otherwise. */
  template?: BoardTemplate;
}

type BoardResponse = { board: BoardSummary };

export const boardsApi = {
  list: async (signal?: AbortSignal) =>
    (await apiFetch<{ boards: BoardSummary[] }>('/api/boards', { signal })).boards,

  get: async (boardId: string, signal?: AbortSignal) =>
    (await apiFetch<{ board: BoardDetail }>(`/api/boards/${boardId}`, { signal })).board,

  create: async (input: CreateBoardInput) =>
    (await apiFetch<BoardResponse>('/api/boards', { method: 'POST', body: input })).board,

  rename: async (boardId: string, title: string) =>
    (
      await apiFetch<BoardResponse>(`/api/boards/${boardId}`, {
        method: 'PATCH',
        body: { title },
      })
    ).board,

  remove: (boardId: string) => apiFetch<void>(`/api/boards/${boardId}`, { method: 'DELETE' }),
};
