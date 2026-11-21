import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { signRefreshToken } from '../src/lib/tokens';
import { closeRealtimeServer, createRealtimeServer } from '../src/realtime/server';
import {
  api,
  bearer,
  createBoard,
  createCard,
  createColumn,
  createUserDirect,
  inviteMember,
  removeMember,
  type DirectUser,
} from './helpers/api';
import { resetDatabase } from './helpers/db';

/** The websocket must not become a way around the REST guards. */

let httpServer: HttpServer;
let url: string;
const open: ClientSocket[] = [];

beforeAll(async () => {
  httpServer = createServer(createApp());
  createRealtimeServer(httpServer);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await closeRealtimeServer();
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
});

afterEach(() => {
  for (const socket of open.splice(0)) socket.disconnect();
});

/** Resolves on a successful handshake, rejects with the server's refusal. */
function connect(auth: Record<string, unknown>): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = connectClient(url, { auth, transports: ['websocket'], reconnection: false });
    open.push(socket);
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
  });
}

function joinBoard(socket: ClientSocket, boardId: string): Promise<unknown> {
  return new Promise((resolve) => socket.emit('board:join', boardId, resolve));
}

function nextEvent(socket: ClientSocket, event: string, ms = 3000): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no "${event}" within ${ms}ms`)), ms);
    socket.once(event, (payload: unknown) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

/** Resolves only if the event does NOT arrive — the interesting case for a stranger. */
function expectSilence(socket: ClientSocket, event: string, ms = 600): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    socket.once(event, (payload: unknown) => {
      clearTimeout(timer);
      reject(
        new Error(`received "${event}" it should never have seen: ${JSON.stringify(payload)}`),
      );
    });
  });
}

describe('handshake — who are you', () => {
  beforeEach(resetDatabase);

  it('refuses a connection with no token', async () => {
    await expect(connect({})).rejects.toMatchObject({
      message: 'Missing access token',
      data: { code: 'unauthorized' },
    });
  });

  it('refuses a forged token', async () => {
    await expect(connect({ token: 'not.a.token' })).rejects.toMatchObject({
      data: { code: 'unauthorized' },
    });
  });

  /**
   * A refresh token is a validly signed JWT — just signed with the other
   * secret, for the one endpoint that may spend it. It must not open a socket.
   */
  it('refuses a refresh token used as an access token', async () => {
    const user = await createUserDirect('alice');
    const refresh = signRefreshToken(user.id);

    await expect(connect({ token: refresh.token })).rejects.toMatchObject({
      data: { code: 'unauthorized' },
    });
  });

  it('accepts a valid access token', async () => {
    const user = await createUserDirect('alice');
    const socket = await connect({ token: user.token });
    expect(socket.connected).toBe(true);
  });

  /** The client reconnects with a fresh token only on this exact reason. */
  it('drops the connection when the access token expires', async () => {
    const user = await createUserDirect('alice');
    const shortLived = jwt.sign({}, env.JWT_ACCESS_SECRET, { subject: user.id, expiresIn: 1 });
    const socket = await connect({ token: shortLived });

    const reason = await new Promise((resolve) => socket.once('disconnect', resolve));
    expect(reason).toBe('io server disconnect');
  });
});

describe('joining a room — may you have this board', () => {
  let alice: DirectUser;
  let mallory: DirectUser;
  let boardId: string;

  beforeEach(async () => {
    await resetDatabase();
    [alice, mallory] = await Promise.all([createUserDirect('alice'), createUserDirect('mallory')]);
    boardId = await createBoard(alice.token, 'Alice board');
  });

  it('lets a member in', async () => {
    const socket = await connect({ token: alice.token });
    await expect(joinBoard(socket, boardId)).resolves.toEqual({ ok: true, boardId });
  });

  it('keeps a non-member out', async () => {
    const socket = await connect({ token: mallory.token });
    await expect(joinBoard(socket, boardId)).resolves.toEqual({
      ok: false,
      error: 'Board not found',
    });
  });

  it('answers the same for a board that does not exist', async () => {
    const socket = await connect({ token: mallory.token });
    const foreign = await joinBoard(socket, boardId);
    const missing = await joinBoard(socket, '00000000-0000-4000-8000-000000000000');

    // Same rule as the REST 404: a board you cannot see is indistinguishable
    // from one that is not there.
    expect(missing).toEqual(foreign);
  });

  it('rejects a malformed board id', async () => {
    const socket = await connect({ token: alice.token });
    await expect(joinBoard(socket, 'not-a-uuid')).resolves.toEqual({
      ok: false,
      error: 'Invalid board id',
    });
  });

  /** The point of the whole exercise: a refused join means no traffic, ever. */
  it('sends a refused listener nothing when the board changes', async () => {
    const intruder = await connect({ token: mallory.token });
    await joinBoard(intruder, boardId);

    const silence = expectSilence(intruder, 'column:created');
    await createColumn(alice.token, boardId, 'To Do');
    await expect(silence).resolves.toBeUndefined();
  });

  it('stops delivering after board:leave', async () => {
    const socket = await connect({ token: alice.token });
    await joinBoard(socket, boardId);
    socket.emit('board:leave', boardId);
    await new Promise((resolve) => setTimeout(resolve, 100));

    const silence = expectSilence(socket, 'column:created');
    await createColumn(alice.token, boardId, 'To Do');
    await expect(silence).resolves.toBeUndefined();
  });
});

describe('broadcasts', () => {
  let alice: DirectUser;
  let bob: DirectUser;
  let boardId: string;
  let columnId: string;

  beforeEach(async () => {
    await resetDatabase();
    [alice, bob] = await Promise.all([createUserDirect('alice'), createUserDirect('bob')]);
    boardId = await createBoard(alice.token, 'Shared board');
    await prisma.membership.create({ data: { boardId, userId: bob.id, role: 'MEMBER' } });
    columnId = await createColumn(alice.token, boardId, 'To Do');
  });

  it('reaches the other member when a card is created', async () => {
    const watcher = await connect({ token: bob.token });
    await joinBoard(watcher, boardId);

    const event = nextEvent(watcher, 'card:created');
    await createCard(alice.token, columnId, 'Write tests');

    await expect(event).resolves.toMatchObject({
      boardId,
      columnId,
      card: { title: 'Write tests' },
    });
  });

  it('carries the server state of every column a move touched', async () => {
    const secondColumn = await createColumn(alice.token, boardId, 'Doing');
    const cardId = await createCard(alice.token, columnId, 'A');

    const watcher = await connect({ token: bob.token });
    await joinBoard(watcher, boardId);

    const event = nextEvent(watcher, 'cards:moved');
    await api()
      .patch(`/api/cards/${cardId}/move`)
      .set(bearer(alice.token))
      .send({ columnId: secondColumn, position: 0 })
      .expect(200);

    const payload = (await event) as { columns: Array<{ id: string; cards: unknown[] }> };
    expect(payload.columns).toHaveLength(2);
    expect(payload.columns.find((c) => c.id === secondColumn)?.cards).toHaveLength(1);
  });

  /**
   * The author already applied the change optimistically; echoing it back
   * would make their own edit arrive twice and re-render for nothing.
   */
  it('skips the socket that caused the change', async () => {
    const author = await connect({ token: alice.token });
    const watcher = await connect({ token: bob.token });
    await Promise.all([joinBoard(author, boardId), joinBoard(watcher, boardId)]);

    const authorHearsNothing = expectSilence(author, 'card:created');
    const watcherHears = nextEvent(watcher, 'card:created');

    await api()
      .post(`/api/columns/${columnId}/cards`)
      .set(bearer(alice.token))
      .set('X-Socket-Id', author.id!)
      .send({ title: 'From the author' })
      .expect(201);

    await expect(watcherHears).resolves.toMatchObject({ card: { title: 'From the author' } });
    await expect(authorHearsNothing).resolves.toBeUndefined();
  });

  it('still reaches the author when no socket id is sent', async () => {
    const author = await connect({ token: alice.token });
    await joinBoard(author, boardId);

    const event = nextEvent(author, 'card:created');
    await createCard(alice.token, columnId, 'No header');

    await expect(event).resolves.toMatchObject({ card: { title: 'No header' } });
  });
});

describe('membership changes', () => {
  let owner: DirectUser;
  let member: DirectUser;
  let boardId: string;
  let columnId: string;

  beforeEach(async () => {
    await resetDatabase();
    [owner, member] = await Promise.all([createUserDirect('owner'), createUserDirect('member')]);
    boardId = await createBoard(owner.token, 'Team board');
    columnId = await createColumn(owner.token, boardId, 'To Do');
    await inviteMember(owner.token, boardId, member.email).expect(201);
  });

  it('tells the other members who joined', async () => {
    const newcomer = await createUserDirect('newcomer');
    const watcher = await connect({ token: member.token });
    await joinBoard(watcher, boardId);

    const event = nextEvent(watcher, 'member:added');
    await inviteMember(owner.token, boardId, newcomer.email).expect(201);

    await expect(event).resolves.toMatchObject({ boardId, member: { userId: newcomer.id } });
  });

  it('evicts a removed member at once and tells them why', async () => {
    const removed = await connect({ token: member.token });
    await joinBoard(removed, boardId);

    const notice = nextEvent(removed, 'board:access-revoked');
    await removeMember(owner.token, boardId, member.id).expect(204);
    await expect(notice).resolves.toEqual({ boardId });

    const silence = expectSilence(removed, 'card:created');
    await createCard(owner.token, columnId, 'After removal');
    await expect(silence).resolves.toBeUndefined();
  });

  it('evicts every tab of the removed member', async () => {
    const tabs = await Promise.all([
      connect({ token: member.token }),
      connect({ token: member.token }),
    ]);
    await Promise.all(tabs.map((tab) => joinBoard(tab, boardId)));

    const notices = tabs.map((tab) => nextEvent(tab, 'board:access-revoked'));
    await removeMember(owner.token, boardId, member.id).expect(204);
    await expect(Promise.all(notices)).resolves.toHaveLength(2);
  });

  it('tells the remaining members, but not the removed one', async () => {
    const stays = await connect({ token: owner.token });
    const removed = await connect({ token: member.token });
    await Promise.all([joinBoard(stays, boardId), joinBoard(removed, boardId)]);

    const told = nextEvent(stays, 'member:removed');
    const notTold = expectSilence(removed, 'member:removed');
    await removeMember(owner.token, boardId, member.id).expect(204);

    await expect(told).resolves.toEqual({ boardId, userId: member.id });
    await expect(notTold).resolves.toBeUndefined();
  });

  it('refuses to let a removed member back into the room', async () => {
    const socket = await connect({ token: member.token });
    await removeMember(owner.token, boardId, member.id).expect(204);

    await expect(joinBoard(socket, boardId)).resolves.toEqual({
      ok: false,
      error: 'Board not found',
    });
  });

  it('leaves the other boards of that member alone', async () => {
    const otherBoard = await createBoard(owner.token, 'Other board');
    const otherColumn = await createColumn(owner.token, otherBoard, 'To Do');
    await inviteMember(owner.token, otherBoard, member.email).expect(201);

    const socket = await connect({ token: member.token });
    await Promise.all([joinBoard(socket, boardId), joinBoard(socket, otherBoard)]);
    await removeMember(owner.token, boardId, member.id).expect(204);

    const event = nextEvent(socket, 'card:created');
    await createCard(owner.token, otherColumn, 'Still visible');
    await expect(event).resolves.toMatchObject({ boardId: otherBoard });
  });
});
