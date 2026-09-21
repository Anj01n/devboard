import { prisma } from '../src/lib/prisma';
import {
  api,
  bearer,
  createBoard,
  createCard,
  createColumn,
  createUserDirect,
  moveCard,
  type DirectUser,
} from './helpers/api';
import { describeLayout, resetDatabase } from './helpers/db';

/**
 * Authorization tests. `requireAuth` answers "who are you"; everything here is
 * about the second question — "may you have THIS object" — which is where IDOR
 * lives.
 *
 * Cast: alice owns a board, bob is a MEMBER of it, mallory is a stranger with a
 * board of her own.
 */
interface World {
  alice: DirectUser;
  bob: DirectUser;
  mallory: DirectUser;
  boardId: string;
  columnId: string;
  cardId: string;
  malloryColumnId: string;
}

const NONEXISTENT_ID = '00000000-0000-4000-8000-000000000000';

let w: World;

beforeEach(async () => {
  await resetDatabase();

  const [alice, bob, mallory] = await Promise.all([
    createUserDirect('alice'),
    createUserDirect('bob'),
    createUserDirect('mallory'),
  ]);

  const boardId = await createBoard(alice.token, 'Alice private board');
  const columnId = await createColumn(alice.token, boardId, 'To Do');
  const cardId = await createCard(alice.token, columnId, 'Secret card');
  // Simulates an accepted invite; the members module comes later.
  await prisma.membership.create({ data: { boardId, userId: bob.id, role: 'MEMBER' } });

  const malloryBoard = await createBoard(mallory.token, 'Mallory board');
  const malloryColumnId = await createColumn(mallory.token, malloryBoard, 'Elsewhere');

  w = { alice, bob, mallory, boardId, columnId, cardId, malloryColumnId };
});

type Method = 'get' | 'post' | 'patch' | 'delete';
interface RouteCase {
  method: Method;
  path: string;
  body?: object;
}

const send = (token: string | null, { method, path, body }: RouteCase) => {
  const req = api()[method](path);
  if (token) req.set(bearer(token));
  return body ? req.send(body) : req;
};

/** Everything a board state can be compared by: its title plus the full layout. */
const snapshot = async () => {
  const board = await prisma.board.findUnique({ where: { id: w.boardId } });
  return `${board?.title ?? '<deleted>'} | ${await describeLayout(w.boardId)}`;
};

// Every route that addresses one specific board, column or card.
const ROUTES: Array<[string, () => RouteCase]> = [
  ['GET board', () => ({ method: 'get', path: `/api/boards/${w.boardId}` })],
  [
    'PATCH board',
    () => ({ method: 'patch', path: `/api/boards/${w.boardId}`, body: { title: 'x' } }),
  ],
  ['DELETE board', () => ({ method: 'delete', path: `/api/boards/${w.boardId}` })],
  [
    'POST column',
    () => ({ method: 'post', path: `/api/boards/${w.boardId}/columns`, body: { title: 'x' } }),
  ],
  [
    'PATCH column',
    () => ({ method: 'patch', path: `/api/columns/${w.columnId}`, body: { title: 'x' } }),
  ],
  ['DELETE column', () => ({ method: 'delete', path: `/api/columns/${w.columnId}` })],
  [
    'move column',
    () => ({ method: 'patch', path: `/api/columns/${w.columnId}/move`, body: { position: 0 } }),
  ],
  [
    'POST card',
    () => ({ method: 'post', path: `/api/columns/${w.columnId}/cards`, body: { title: 'x' } }),
  ],
  ['PATCH card', () => ({ method: 'patch', path: `/api/cards/${w.cardId}`, body: { title: 'x' } })],
  ['DELETE card', () => ({ method: 'delete', path: `/api/cards/${w.cardId}` })],
  [
    'move card',
    () => ({
      method: 'patch',
      path: `/api/cards/${w.cardId}/move`,
      body: { columnId: w.columnId, position: 0 },
    }),
  ],
];

describe('IDOR through the URL', () => {
  test.each(ROUTES)('%s as a non-member -> 404 and nothing changes', async (_label, route) => {
    const before = await snapshot();

    await send(w.mallory.token, route()).expect(404);

    expect(await snapshot()).toBe(before);
  });

  test.each(ROUTES)('%s without a token -> 401', async (_label, route) => {
    await send(null, route()).expect(401);
  });

  it('never lists a board the caller does not belong to', async () => {
    const res = await api().get('/api/boards').set(bearer(w.mallory.token)).expect(200);
    const ids = (res.body.boards as Array<{ id: string }>).map((b) => b.id);
    expect(ids).not.toContain(w.boardId);
  });

  it('lists a board for its members, with their own role', async () => {
    const res = await api().get('/api/boards').set(bearer(w.bob.token)).expect(200);
    const board = (res.body.boards as Array<{ id: string; role: string }>).find(
      (b) => b.id === w.boardId,
    );
    expect(board?.role).toBe('MEMBER');
  });
});

describe('404 vs 403', () => {
  /**
   * The point of answering 404 to a non-member: from the outside, "exists but
   * not yours" must be indistinguishable from "does not exist". Not just the
   * status — the whole response, or the body becomes the oracle instead.
   */
  it.each([
    ['board', (id: string): RouteCase => ({ method: 'get', path: `/api/boards/${id}` })],
    [
      'column',
      (id: string): RouteCase => ({
        method: 'patch',
        path: `/api/columns/${id}`,
        body: { title: 'x' },
      }),
    ],
    [
      'card',
      (id: string): RouteCase => ({
        method: 'patch',
        path: `/api/cards/${id}`,
        body: { title: 'x' },
      }),
    ],
  ])('a foreign %s looks exactly like a nonexistent one', async (kind, route) => {
    const realId = { board: w.boardId, column: w.columnId, card: w.cardId }[kind]!;

    const foreign = await send(w.mallory.token, route(realId));
    const missing = await send(w.mallory.token, route(NONEXISTENT_ID));

    expect(foreign.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(foreign.body).toEqual(missing.body);
  });

  it('answers 401, not 404, to an anonymous caller — authentication comes first', async () => {
    await api().get(`/api/boards/${NONEXISTENT_ID}`).expect(401);
  });

  /**
   * Once membership is proven, the caller already knows the board exists — so
   * a 403 for an owner-only action reveals nothing new, and is the honest answer.
   */
  it('gives a member 403 on owner-only actions', async () => {
    await api()
      .patch(`/api/boards/${w.boardId}`)
      .set(bearer(w.bob.token))
      .send({ title: 'x' })
      .expect(403);
    await api().delete(`/api/boards/${w.boardId}`).set(bearer(w.bob.token)).expect(403);
  });

  it('lets a member read the board and work inside it', async () => {
    await api().get(`/api/boards/${w.boardId}`).set(bearer(w.bob.token)).expect(200);
    await createColumn(w.bob.token, w.boardId, 'Bob column');
    await createCard(w.bob.token, w.columnId, 'Bob card');
    await moveCard(w.bob.token, w.cardId, w.columnId, 1).expect(200);
  });

  it('lets the owner administer the board', async () => {
    await api()
      .patch(`/api/boards/${w.boardId}`)
      .set(bearer(w.alice.token))
      .send({ title: 'Renamed' })
      .expect(200);
    await api().delete(`/api/boards/${w.boardId}`).set(bearer(w.alice.token)).expect(204);
  });
});

describe('IDOR through the body', () => {
  /**
   * The URL guard proves access to the board the card is in NOW. The target
   * column arrives in the body — without a check scoped to that same board, a
   * legitimate user could push their card onto a board they do not belong to.
   */
  it('refuses to move a card into a column on another board', async () => {
    const before = await snapshot();

    await moveCard(w.alice.token, w.cardId, w.malloryColumnId, 0).expect(404);

    expect(await snapshot()).toBe(before);
    expect(await prisma.card.count({ where: { columnId: w.malloryColumnId } })).toBe(0);
  });

  it('refuses it for a member too, not only for the owner', async () => {
    await moveCard(w.bob.token, w.cardId, w.malloryColumnId, 0).expect(404);
  });

  it('answers a foreign target column exactly like a nonexistent one', async () => {
    const foreign = await moveCard(w.alice.token, w.cardId, w.malloryColumnId, 0);
    const missing = await moveCard(w.alice.token, w.cardId, NONEXISTENT_ID, 0);

    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual(missing.body);
  });
});

describe('input validation at the boundary', () => {
  it.each([
    ['board', '/api/boards/not-a-uuid'],
    ['column', '/api/columns/not-a-uuid'],
    ['card', '/api/cards/not-a-uuid'],
  ])('rejects a malformed %s id with 400 before any query', async (_kind, path) => {
    await api().patch(path).set(bearer(w.alice.token)).send({ title: 'x' }).expect(400);
  });

  it('rejects a malformed target column id in the move body', async () => {
    await api()
      .patch(`/api/cards/${w.cardId}/move`)
      .set(bearer(w.alice.token))
      .send({ columnId: 'not-a-uuid', position: 0 })
      .expect(400);
  });

  it('strips unknown fields instead of passing them to the database', async () => {
    const res = await api()
      .post('/api/boards')
      .set(bearer(w.mallory.token))
      .send({ title: 'Mine', ownerId: w.alice.id })
      .expect(201);

    // Mallory tried to create a board owned by Alice; the extra field was dropped.
    expect(res.body.board.ownerId).toBe(w.mallory.id);
  });
});
