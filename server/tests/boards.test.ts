import { prisma } from '../src/lib/prisma';
import { api, bearer, createUserDirect, type DirectUser } from './helpers/api';
import { describeLayout, findPositionViolation, resetDatabase } from './helpers/db';

let alice: DirectUser;

beforeEach(async () => {
  await resetDatabase();
  alice = await createUserDirect('alice');
});

const create = (body: object) => api().post('/api/boards').set(bearer(alice.token)).send(body);
const idOf = (res: { body: unknown }) => (res.body as { board: { id: string } }).board.id;

describe('creating a board', () => {
  it('starts with To do, In progress and Done by default', async () => {
    const boardId = idOf(await create({ title: 'Sprint' }).expect(201));

    expect(await describeLayout(boardId)).toBe('To do[] In progress[] Done[]');
    expect(await findPositionViolation(boardId)).toBeNull();
  });

  it('has no columns with the empty template', async () => {
    const boardId = idOf(await create({ title: 'Sprint', template: 'empty' }).expect(201));

    expect(await describeLayout(boardId)).toBe('');
  });

  it('rejects an unknown template', async () => {
    await create({ title: 'Sprint', template: 'scrum' }).expect(400);
    expect(await prisma.board.count()).toBe(0);
  });

  it('leaves nothing behind if a column cannot be created', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    // The database itself refuses the last column, after the board is already inserted.
    await prisma.$executeRaw`ALTER TABLE "columns" ADD CONSTRAINT "test_no_done" CHECK (title <> 'Done')`;
    try {
      await create({ title: 'Sprint' }).expect(500);
    } finally {
      await prisma.$executeRaw`ALTER TABLE "columns" DROP CONSTRAINT "test_no_done"`;
      jest.restoreAllMocks();
    }

    expect(await prisma.board.count()).toBe(0);
    expect(await prisma.membership.count()).toBe(0);
    expect(await prisma.column.count()).toBe(0);
  });
});
