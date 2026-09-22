import { apiFetch } from './client';
import type { BoardSummary } from './types';

export const boardsApi = {
  list: async (signal?: AbortSignal) =>
    (await apiFetch<{ boards: BoardSummary[] }>('/api/boards', { signal })).boards,
};
