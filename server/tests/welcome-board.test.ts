import { prisma } from '../src/lib/prisma';
import * as activity from '../src/modules/activity/activity.service';
import { api, bearer, PASSWORD, registerUser, uniqueEmail } from './helpers/api';
import { describeLayout, findPositionViolation, resetDatabase } from './helpers/db';

beforeEach(resetDatabase);
afterEach(() => {
  jest.restoreAllMocks();
});

const register = (email: string) =>
  api().post('/api/auth/register').send({ email, password: PASSWORD, name: 'Alice' });

describe('the welcome board', () => {
  it('is waiting for a new user, who owns it', async () => {
    const res = await register(uniqueEmail('alice')).expect(201);
    const { accessToken, welcomeBoardId, user } = res.body as {
      accessToken: string;
      welcomeBoardId: string;
      user: { id: string };
    };

    const list = await api().get('/api/boards').set(bearer(accessToken)).expect(200);

    expect(list.body.boards).toEqual([
      expect.objectContaining({
        id: welcomeBoardId,
        title: 'Welcome to DevBoard',
        ownerId: user.id,
        role: 'OWNER',
      }),
    ]);
  });

  it('has three columns, each with cards, in valid positions', async () => {
    const res = await register(uniqueEmail('alice')).expect(201);
    const boardId = (res.body as { welcomeBoardId: string }).welcomeBoardId;

    expect(await describeLayout(boardId)).toMatch(/^To do\[.+\] In progress\[.+\] Done\[.+\]$/);
    expect(await findPositionViolation(boardId)).toBeNull();
  });

  it('records one CARD_CREATED event per card', async () => {
    const user = await registerUser('alice');

    const cards = await prisma.card.findMany({ select: { id: true } });
    const events = await prisma.activityEvent.findMany();

    expect(events.map((event) => event.cardId).sort()).toEqual(cards.map((card) => card.id).sort());
    expect(events.every((e) => e.type === 'CARD_CREATED' && e.actorId === user.id)).toBe(true);
  });

  it('is private to its user', async () => {
    const alice = await register(uniqueEmail('alice')).expect(201);
    const bob = await registerUser('bob');

    await api()
      .get(`/api/boards/${(alice.body as { welcomeBoardId: string }).welcomeBoardId}`)
      .set(bearer(bob.token))
      .expect(404);
  });

  it('is not created when the email is already taken', async () => {
    const user = await registerUser('alice');
    await register(user.email).expect(409);

    expect(await prisma.board.count()).toBe(1);
  });

  it('rolls the account back if the board fails, so the email stays free to retry', async () => {
    const email = uniqueEmail('alice');
    // The last write of the transaction: by then the user and the board are both inserted.
    jest.spyOn(activity, 'recordActivities').mockRejectedValueOnce(new Error('database is down'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await register(email).expect(500);
    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.board.count()).toBe(0);

    await register(email).expect(201);
  });
});
