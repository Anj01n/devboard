import {
  api,
  bearer,
  createBoard,
  createCard,
  createColumn,
  createUserDirect,
  moveCard,
  moveColumn,
  type DirectUser,
} from './helpers/api';
import { describeLayout, findPositionViolation, readLayout, resetDatabase } from './helpers/db';

/**
 * Ordering strategy under test: dense integers. The promise is that after ANY
 * sequence of creates, moves and deletes, every list has positions exactly
 * 0..n-1 — no gaps, no duplicates — and the order is the one the user asked for.
 */

let user: DirectUser;
let boardId: string;

beforeEach(async () => {
  await resetDatabase();
  user = await createUserDirect('alice');
  boardId = await createBoard(user.token, 'Sprint');
});

afterEach(async () => {
  // Every test in this file must leave the board dense, whatever else it checks.
  expect(await findPositionViolation(boardId)).toBeNull();
});

async function seedColumns(...titles: string[]): Promise<Record<string, string>> {
  const ids: Record<string, string> = {};
  for (const title of titles) ids[title] = await createColumn(user.token, boardId, title);
  return ids;
}

async function seedCards(columnId: string, ...titles: string[]): Promise<Record<string, string>> {
  const ids: Record<string, string> = {};
  for (const title of titles) ids[title] = await createCard(user.token, columnId, title);
  return ids;
}

describe('columns', () => {
  it('appends new columns at the end', async () => {
    await seedColumns('To Do', 'Doing', 'Done');
    expect(await describeLayout(boardId)).toBe('To Do[] Doing[] Done[]');
  });

  it('moves a column up, shifting the ones it passes down', async () => {
    const col = await seedColumns('To Do', 'Doing', 'Done');
    await moveColumn(user.token, col['Done']!, 0).expect(200);
    expect(await describeLayout(boardId)).toBe('Done[] To Do[] Doing[]');
  });

  it('moves a column down, shifting the ones it passes up', async () => {
    const col = await seedColumns('To Do', 'Doing', 'Done');
    await moveColumn(user.token, col['To Do']!, 2).expect(200);
    expect(await describeLayout(boardId)).toBe('Doing[] Done[] To Do[]');
  });

  it('clamps a move past the end instead of rejecting it', async () => {
    const col = await seedColumns('To Do', 'Doing', 'Done');
    await moveColumn(user.token, col['To Do']!, 99).expect(200);
    expect(await describeLayout(boardId)).toBe('Doing[] Done[] To Do[]');
  });

  it('closes the gap when a column is deleted', async () => {
    const col = await seedColumns('To Do', 'Doing', 'Done');
    await api().delete(`/api/columns/${col['Doing']}`).set(bearer(user.token)).expect(204);
    expect(await describeLayout(boardId)).toBe('To Do[] Done[]');
  });
});

describe('cards', () => {
  let col: Record<string, string>;
  beforeEach(async () => {
    col = await seedColumns('To Do', 'Doing');
  });

  it('appends new cards at the end', async () => {
    await seedCards(col['To Do']!, 'A', 'B', 'C');
    expect(await describeLayout(boardId)).toBe('To Do[A,B,C] Doing[]');
  });

  it('moves a card up within its column', async () => {
    const card = await seedCards(col['To Do']!, 'A', 'B', 'C', 'D');
    await moveCard(user.token, card['D']!, col['To Do']!, 1).expect(200);
    expect(await describeLayout(boardId)).toBe('To Do[A,D,B,C] Doing[]');
  });

  it('moves a card down within its column', async () => {
    const card = await seedCards(col['To Do']!, 'A', 'B', 'C', 'D');
    await moveCard(user.token, card['A']!, col['To Do']!, 2).expect(200);
    expect(await describeLayout(boardId)).toBe('To Do[B,C,A,D] Doing[]');
  });

  it('treats a move to its own position as a no-op', async () => {
    const card = await seedCards(col['To Do']!, 'A', 'B', 'C');
    await moveCard(user.token, card['B']!, col['To Do']!, 1).expect(200);
    expect(await describeLayout(boardId)).toBe('To Do[A,B,C] Doing[]');
  });

  it('moves a card across columns, closing the gap and opening a slot', async () => {
    const card = await seedCards(col['To Do']!, 'A', 'B', 'C');
    await seedCards(col['Doing']!, 'X', 'Y');

    const res = await moveCard(user.token, card['B']!, col['Doing']!, 1).expect(200);

    expect(await describeLayout(boardId)).toBe('To Do[A,C] Doing[X,B,Y]');
    // The response carries both affected columns so the client can resync.
    expect((res.body.columns as unknown[]).length).toBe(2);
  });

  it('moves a card into an empty column', async () => {
    const card = await seedCards(col['To Do']!, 'A');
    await moveCard(user.token, card['A']!, col['Doing']!, 0).expect(200);
    expect(await describeLayout(boardId)).toBe('To Do[] Doing[A]');
  });

  /**
   * The two clamps differ by one, and this is the off-by-one worth pinning:
   * within a column the card already occupies a slot (last index = n-1), while
   * arriving from elsewhere it adds one (it may land at index n).
   */
  it('clamps an overshooting move differently within and across columns', async () => {
    const card = await seedCards(col['To Do']!, 'A', 'B', 'C');
    await seedCards(col['Doing']!, 'X', 'Y');

    await moveCard(user.token, card['A']!, col['To Do']!, 99).expect(200);
    expect(await describeLayout(boardId)).toBe('To Do[B,C,A] Doing[X,Y]');

    await moveCard(user.token, card['B']!, col['Doing']!, 99).expect(200);
    expect(await describeLayout(boardId)).toBe('To Do[C,A] Doing[X,Y,B]');
  });

  it('closes the gap when a card is deleted', async () => {
    const card = await seedCards(col['To Do']!, 'A', 'B', 'C');
    await api().delete(`/api/cards/${card['B']}`).set(bearer(user.token)).expect(204);
    expect(await describeLayout(boardId)).toBe('To Do[A,C] Doing[]');
  });

  it('removes the cards of a deleted column with it', async () => {
    await seedCards(col['Doing']!, 'X', 'Y');
    await api().delete(`/api/columns/${col['Doing']}`).set(bearer(user.token)).expect(204);
    expect(await describeLayout(boardId)).toBe('To Do[]');
  });
});

describe('model-based: random move sequences', () => {
  /**
   * Hand-written cases only cover the situations I thought of. This one checks
   * the ones I did not: it applies a long random sequence of moves to both the
   * real API and a trivially-correct in-memory model (plain arrays), and after
   * every single move requires them to agree — same order, and positions still
   * dense.
   *
   * The generator is seeded, so a failure is reproducible: the same seed
   * replays the same sequence.
   */
  function mulberry32(seed: number) {
    let a = seed;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it('keeps the database equal to the model across 60 random moves', async () => {
    const random = mulberry32(20260921);
    const pick = <T>(xs: T[]): T => xs[Math.floor(random() * xs.length)]!;

    const columnIds = Object.values(await seedColumns('A', 'B', 'C'));
    // model[columnId] = card ids in order — the specification, in one line each.
    const model = new Map<string, string[]>(columnIds.map((id) => [id, []]));
    for (let i = 0; i < 9; i++) {
      const columnId = columnIds[i % 3]!;
      model.get(columnId)!.push(await createCard(user.token, columnId, `c${i}`));
    }

    for (let step = 0; step < 60; step++) {
      const allCards = [...model.values()].flat();
      const cardId = pick(allCards);
      const targetId = pick(columnIds);
      // Sometimes deliberately past the end, to exercise the clamp.
      const requested = Math.floor(random() * 6);

      // Model: take the card out, clamp against the list it lands in, insert.
      const source = [...model.values()].find((cards) => cards.includes(cardId))!;
      source.splice(source.indexOf(cardId), 1);
      const target = model.get(targetId)!;
      target.splice(Math.min(requested, target.length), 0, cardId);

      await moveCard(user.token, cardId, targetId, requested).expect(200);

      const actual = await readLayout(boardId);
      const context = `step ${step}: move ${cardId} -> ${targetId}@${requested}`;
      for (const column of actual) {
        expect({ context, cards: column.cards.map((c) => c.id) }).toEqual({
          context,
          cards: model.get(column.id),
        });
      }
      expect(await findPositionViolation(boardId)).toBeNull();
    }
  });
});
