import { prisma } from '../src/lib/prisma';
import {
  api,
  bearer,
  createBoard,
  createCard,
  createColumn,
  createUserDirect,
  inviteMember,
  moveCard,
  type DirectUser,
} from './helpers/api';
import { resetDatabase } from './helpers/db';

interface Analytics {
  doneColumn: { id: string; title: string } | null;
  summary: {
    totalCards: number;
    openCards: number;
    createdLast7Days: number;
    completedLast7Days: number;
    activeMembersLast7Days: number;
  };
  columns: Array<{ id: string; title: string; cardCount: number }>;
  daily: Array<{ day: string; created: number; completed: number }>;
  members: Array<{ userId: string | null; name: string; events: number }>;
}

let alice: DirectUser;
let bob: DirectUser;
let boardId: string;
let todo: string;
let done: string;

beforeEach(async () => {
  await resetDatabase();
  [alice, bob] = await Promise.all([createUserDirect('alice'), createUserDirect('bob')]);
  boardId = await createBoard(alice.token, 'Analytics board');
  todo = await createColumn(alice.token, boardId, 'To Do');
  done = await createColumn(alice.token, boardId, 'Done');
  await inviteMember(alice.token, boardId, bob.email).expect(201);
});

const events = () =>
  prisma.activityEvent.findMany({ where: { boardId }, orderBy: { createdAt: 'asc' } });

async function analytics(token = alice.token): Promise<Analytics> {
  const res = await api().get(`/api/boards/${boardId}/analytics`).set(bearer(token)).expect(200);
  return (res.body as { analytics: Analytics }).analytics;
}

describe('the activity log', () => {
  it('records each card change with a snapshot of its titles', async () => {
    const cardId = await createCard(alice.token, todo, 'Write the spec');
    await api()
      .patch(`/api/cards/${cardId}`)
      .set(bearer(bob.token))
      .send({ title: 'Write the spec v2' })
      .expect(200);
    await moveCard(alice.token, cardId, done, 0).expect(200);
    await api().delete(`/api/cards/${cardId}`).set(bearer(alice.token)).expect(204);

    const log = await events();
    expect(log.map((e) => [e.type, e.actorName, e.cardTitle])).toEqual([
      ['CARD_CREATED', 'alice', 'Write the spec'],
      ['CARD_UPDATED', 'bob', 'Write the spec v2'],
      ['CARD_MOVED', 'alice', 'Write the spec v2'],
      ['CARD_DELETED', 'alice', 'Write the spec v2'],
    ]);
    expect(log[2]).toMatchObject({ fromColumnTitle: 'To Do', toColumnTitle: 'Done' });
  });

  it('does not count reordering within a column as activity', async () => {
    const a = await createCard(alice.token, todo, 'A');
    await createCard(alice.token, todo, 'B');
    await moveCard(alice.token, a, todo, 1).expect(200);

    expect((await events()).map((e) => e.type)).toEqual(['CARD_CREATED', 'CARD_CREATED']);
  });

  it('keeps the history after the card and its column are deleted', async () => {
    const cardId = await createCard(alice.token, todo, 'Short-lived');
    await api().delete(`/api/columns/${todo}`).set(bearer(alice.token)).expect(204);

    expect(await prisma.card.count({ where: { id: cardId } })).toBe(0);
    expect(await events()).toEqual([
      expect.objectContaining({ cardId, cardTitle: 'Short-lived', toColumnTitle: 'To Do' }),
    ]);
  });

  it('keeps the actor name after the account is deleted', async () => {
    await createCard(bob.token, todo, 'From Bob');
    await prisma.user.delete({ where: { id: bob.id } });

    expect(await events()).toEqual([expect.objectContaining({ actorId: null, actorName: 'bob' })]);
  });

  it('writes nothing when the change itself is rejected', async () => {
    const cardId = await createCard(alice.token, todo, 'Stays put');
    const mallory = await createUserDirect('mallory');
    const foreignBoard = await createBoard(mallory.token, 'Elsewhere');
    const foreignColumn = await createColumn(mallory.token, foreignBoard, 'Theirs');

    await moveCard(alice.token, cardId, foreignColumn, 0).expect(404);

    expect((await events()).map((e) => e.type)).toEqual(['CARD_CREATED']);
  });

  /**
   * The other direction of atomicity: if the event cannot be written, the
   * change must not happen either. A trigger makes the insert fail for real.
   */
  it('rolls the change back when the event cannot be written', async () => {
    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION reject_activity() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'activity log unavailable'; END $$ LANGUAGE plpgsql`);
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER reject_activity BEFORE INSERT ON activity_events
      FOR EACH ROW EXECUTE FUNCTION reject_activity()`);

    try {
      await api()
        .post(`/api/columns/${todo}/cards`)
        .set(bearer(alice.token))
        .send({ title: 'Must not exist' })
        .expect(500);
      expect(await prisma.card.count({ where: { columnId: todo } })).toBe(0);
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER reject_activity ON activity_events');
      await prisma.$executeRawUnsafe('DROP FUNCTION reject_activity()');
    }
  });
});

describe('GET /boards/:id/analytics', () => {
  it('is visible to members and hidden from everyone else', async () => {
    const mallory = await createUserDirect('mallory');
    await analytics(bob.token);
    await api().get(`/api/boards/${boardId}/analytics`).set(bearer(mallory.token)).expect(404);
  });

  it('counts cards per column and treats the last column as done', async () => {
    await createCard(alice.token, todo, 'A');
    await createCard(alice.token, todo, 'B');
    const c = await createCard(alice.token, todo, 'C');
    await moveCard(alice.token, c, done, 0).expect(200);

    const result = await analytics();
    expect(result.doneColumn).toEqual({ id: done, title: 'Done' });
    expect(result.columns.map((col) => [col.title, col.cardCount])).toEqual([
      ['To Do', 2],
      ['Done', 1],
    ]);
    expect(result.summary).toMatchObject({ totalCards: 3, openCards: 2, createdLast7Days: 3 });
  });

  it('returns every day of the window, zeros included', async () => {
    await createCard(alice.token, todo, 'Today');

    const { daily } = await analytics();
    expect(daily).toHaveLength(14);
    expect(daily.at(-1)).toMatchObject({
      day: new Date().toISOString().slice(0, 10),
      created: 1,
    });
    expect(daily.slice(0, -1).every((d) => d.created === 0 && d.completed === 0)).toBe(true);
  });

  it('counts a card completed once even if it reaches done twice', async () => {
    const cardId = await createCard(alice.token, todo, 'Bouncy');
    await moveCard(alice.token, cardId, done, 0).expect(200);
    await moveCard(alice.token, cardId, todo, 0).expect(200);
    await moveCard(alice.token, cardId, done, 0).expect(200);

    const result = await analytics();
    expect(result.summary.completedLast7Days).toBe(1);
    expect(result.daily.at(-1)?.completed).toBe(1);
  });

  it('ranks members by activity and drops events outside the window', async () => {
    await createCard(alice.token, todo, 'One');
    await createCard(alice.token, todo, 'Two');
    await createCard(bob.token, todo, 'Three');
    await prisma.activityEvent.create({
      data: {
        boardId,
        type: 'CARD_CREATED',
        actorId: bob.id,
        actorName: 'bob',
        cardId: '00000000-0000-4000-8000-000000000000',
        cardTitle: 'Ancient',
        createdAt: new Date(Date.now() - 40 * 24 * 3600 * 1000),
      },
    });

    const result = await analytics();
    expect(result.members.map((m) => [m.name, m.events])).toEqual([
      ['alice', 2],
      ['bob', 1],
    ]);
    expect(result.summary.activeMembersLast7Days).toBe(2);
  });
});
