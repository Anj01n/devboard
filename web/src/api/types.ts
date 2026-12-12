export interface User {
  id: string;
  email: string;
  name: string;
}

/** What login, register and refresh all return. */
export interface Session {
  user: User;
  accessToken: string;
}

/** Registration also creates an example board; new users land on it. */
export interface NewAccount extends Session {
  welcomeBoardId: string;
}

export type Role = 'OWNER' | 'MEMBER';

export interface Member {
  userId: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: string;
}

/** Which columns a new board starts with. */
export type BoardTemplate = 'kanban' | 'empty';

export interface BoardSummary {
  id: string;
  title: string;
  ownerId: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

export interface Card {
  id: string;
  title: string;
  description: string | null;
  position: number;
}

export interface Column {
  id: string;
  title: string;
  position: number;
  cards: Card[];
}

/** GET /api/boards/:id — the whole board, columns and cards in display order. */
export interface BoardDetail extends BoardSummary {
  columns: Column[];
}
