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

export type Role = 'OWNER' | 'MEMBER';

export interface BoardSummary {
  id: string;
  title: string;
  ownerId: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
}
