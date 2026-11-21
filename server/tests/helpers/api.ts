import request from 'supertest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { signAccessToken } from '../../src/lib/tokens';

/**
 * The app is built from the same factory the server uses, and supertest drives
 * it in-process — no port is opened. This is the payoff of `createApp()` being
 * a factory instead of a module that calls `listen()` on import.
 */
const app = createApp();
export const api = () => request(app);

export const PASSWORD = 'correct horse battery';

let sequence = 0;
export const uniqueEmail = (label: string) => `${label}-${Date.now()}-${++sequence}@test.local`;

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/**
 * Pulls "devboard_refresh=<value>" out of a response, ready to send back in a
 * Cookie header. Returns the full Set-Cookie line too, for attribute checks.
 */
export function readRefreshCookie(res: request.Response): { pair: string; raw: string } | null {
  const header: unknown = res.headers['set-cookie'];
  const lines = Array.isArray(header) ? header.filter((h) => typeof h === 'string') : [];
  const raw = lines.find((line) => line.startsWith('devboard_refresh='));
  if (!raw) return null;
  return { pair: raw.split(';')[0] ?? '', raw };
}

export interface TestUser {
  id: string;
  email: string;
  token: string;
  /** "devboard_refresh=..." as issued at registration. */
  refreshCookie: string;
}

export async function registerUser(label = 'user'): Promise<TestUser> {
  const email = uniqueEmail(label);
  const res = await api()
    .post('/api/auth/register')
    .send({ email, password: PASSWORD, name: label })
    .expect(201);

  const body = res.body as { user: { id: string }; accessToken: string };
  const cookie = readRefreshCookie(res);
  if (!cookie) throw new Error('register did not set a refresh cookie');

  return { id: body.user.id, email, token: body.accessToken, refreshCookie: cookie.pair };
}

export interface DirectUser {
  id: string;
  email: string;
  token: string;
}

/**
 * A user created straight in the database, with a token signed by the real
 * signing function. For tests where authentication is NOT the subject: it
 * skips bcrypt (~250ms per user by design) without faking anything the code
 * under test depends on — the guard verifies this token exactly as any other.
 */
export async function createUserDirect(label = 'user'): Promise<DirectUser> {
  const user = await prisma.user.create({
    data: { email: uniqueEmail(label), name: label, passwordHash: 'not-a-real-hash' },
  });
  return { id: user.id, email: user.email, token: signAccessToken(user.id) };
}

export function inviteMember(token: string, boardId: string, email: string) {
  return api().post(`/api/boards/${boardId}/members`).set(bearer(token)).send({ email });
}

export function removeMember(token: string, boardId: string, userId: string) {
  return api().delete(`/api/boards/${boardId}/members/${userId}`).set(bearer(token));
}

export async function createBoard(token: string, title = 'Board'): Promise<string> {
  const res = await api().post('/api/boards').set(bearer(token)).send({ title }).expect(201);
  return (res.body as { board: { id: string } }).board.id;
}

export async function createColumn(token: string, boardId: string, title: string): Promise<string> {
  const res = await api()
    .post(`/api/boards/${boardId}/columns`)
    .set(bearer(token))
    .send({ title })
    .expect(201);
  return (res.body as { column: { id: string } }).column.id;
}

export async function createCard(token: string, columnId: string, title: string): Promise<string> {
  const res = await api()
    .post(`/api/columns/${columnId}/cards`)
    .set(bearer(token))
    .send({ title })
    .expect(201);
  return (res.body as { card: { id: string } }).card.id;
}

export function moveCard(token: string, cardId: string, columnId: string, position: number) {
  return api().patch(`/api/cards/${cardId}/move`).set(bearer(token)).send({ columnId, position });
}

export function moveColumn(token: string, columnId: string, position: number) {
  return api().patch(`/api/columns/${columnId}/move`).set(bearer(token)).send({ position });
}
