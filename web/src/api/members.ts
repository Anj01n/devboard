import { apiFetch } from './client';
import type { Member } from './types';

const path = (boardId: string) => `/api/boards/${boardId}/members`;

export const membersApi = {
  list: async (boardId: string, signal?: AbortSignal) =>
    (await apiFetch<{ members: Member[] }>(path(boardId), { signal })).members,

  invite: async (boardId: string, email: string) =>
    (await apiFetch<{ member: Member }>(path(boardId), { method: 'POST', body: { email } })).member,

  remove: (boardId: string, userId: string) =>
    apiFetch<void>(`${path(boardId)}/${userId}`, { method: 'DELETE' }),
};
