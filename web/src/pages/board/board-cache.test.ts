import { describe, expect, it } from 'vitest';
import type { BoardDetail, Card } from '../../api/types';
import {
  addCard,
  addColumn,
  applyColumnOrder,
  moveCard,
  moveColumn,
  normalize,
  removeCard,
  removeColumn,
  renameColumn,
  replaceColumns,
  updateCard,
} from './board-cache';

const card = (id: string): Card => ({ id, title: id, description: null, position: 0 });

/** Builds a board from a compact spec: { 'To Do': ['A', 'B'], Done: [] }. */
function board(spec: Record<string, string[]>): BoardDetail {
  return normalize({
    id: 'b1',
    title: 'Board',
    ownerId: 'u1',
    role: 'OWNER',
    createdAt: '',
    updatedAt: '',
    columns: Object.entries(spec).map(([title, cards]) => ({
      id: title,
      title,
      position: 0,
      cards: cards.map(card),
    })),
  });
}

/** Back to the compact spec, so assertions read like the layout on screen. */
const layout = (b: BoardDetail) =>
  Object.fromEntries(b.columns.map((c) => [c.title, c.cards.map((k) => k.id)]));

/** Positions must equal array indexes everywhere — the server's invariant. */
function expectDense(b: BoardDetail) {
  b.columns.forEach((column, i) => {
    expect(column.position).toBe(i);
    column.cards.forEach((c, j) => expect(c.position).toBe(j));
  });
}

/** Freezes the whole tree: any in-place mutation then throws. */
function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe('moveCard — must match the server exactly', () => {
  it('moves up within a column', () => {
    const b = moveCard(board({ T: ['A', 'B', 'C', 'D'] }), 'D', 'T', 1);
    expect(layout(b)).toEqual({ T: ['A', 'D', 'B', 'C'] });
    expectDense(b);
  });

  it('moves down within a column', () => {
    const b = moveCard(board({ T: ['A', 'B', 'C', 'D'] }), 'A', 'T', 2);
    expect(layout(b)).toEqual({ T: ['B', 'C', 'A', 'D'] });
  });

  it('moves across columns, closing one gap and opening a slot', () => {
    const b = moveCard(board({ T: ['A', 'B', 'C'], D: ['X', 'Y'] }), 'B', 'D', 1);
    expect(layout(b)).toEqual({ T: ['A', 'C'], D: ['X', 'B', 'Y'] });
    expectDense(b);
  });

  // The same off-by-one the server test pins: n-1 within, n across.
  it('clamps an overshoot to the end, differently within and across columns', () => {
    const start = board({ T: ['A', 'B', 'C'], D: ['X', 'Y'] });
    expect(layout(moveCard(start, 'A', 'T', 99))).toEqual({ T: ['B', 'C', 'A'], D: ['X', 'Y'] });
    expect(layout(moveCard(start, 'A', 'D', 99))).toEqual({ T: ['B', 'C'], D: ['X', 'Y', 'A'] });
  });

  it('moves into an empty column', () => {
    expect(layout(moveCard(board({ T: ['A'], D: [] }), 'A', 'D', 0))).toEqual({ T: [], D: ['A'] });
  });

  it('leaves the board untouched for an unknown card or column', () => {
    const start = board({ T: ['A'] });
    expect(moveCard(start, 'nope', 'T', 0)).toBe(start);
    expect(moveCard(start, 'A', 'nope', 0)).toBe(start);
  });
});

describe('columns', () => {
  it('moves a column with the server clamp', () => {
    const start = board({ A: [], B: [], C: [] });
    expect(Object.keys(layout(moveColumn(start, 'C', 0)))).toEqual(['C', 'A', 'B']);
    expect(Object.keys(layout(moveColumn(start, 'A', 99)))).toEqual(['B', 'C', 'A']);
  });

  it('appends, renames and removes columns, keeping positions dense', () => {
    let b = addColumn(board({ A: ['x'] }), { id: 'B', title: 'B' });
    b = renameColumn(b, 'A', 'Renamed');
    expect(b.columns.map((c) => c.title)).toEqual(['Renamed', 'B']);
    b = removeColumn(b, 'A');
    expect(layout(b)).toEqual({ B: [] });
    expectDense(b);
  });
});

describe('card CRUD', () => {
  it('appends a card and closes the gap after a delete', () => {
    let b = addCard(board({ T: ['A', 'B'] }), 'T', card('C'));
    expect(layout(b)).toEqual({ T: ['A', 'B', 'C'] });
    b = removeCard(b, 'B');
    expect(layout(b)).toEqual({ T: ['A', 'C'] });
    expectDense(b);
  });

  it('updates fields without letting a stale position through', () => {
    const b = updateCard(board({ T: ['A', 'B'] }), { id: 'B', title: 'New', position: 7 });
    const updated = b.columns[0]!.cards[1]!;
    expect(updated.title).toBe('New');
    expect(updated.position).toBe(1);
  });
});

describe('applyColumnOrder', () => {
  it('reorders columns and keeps their cards', () => {
    const b = applyColumnOrder(board({ A: ['1'], B: ['2'], C: ['3'] }), ['C', 'A', 'B']);
    expect(layout(b)).toEqual({ C: ['3'], A: ['1'], B: ['2'] });
    expectDense(b);
  });
});

describe('replaceColumns', () => {
  it('takes the server version of the touched columns and keeps the rest', () => {
    const start = board({ T: ['A', 'B'], D: ['X'] });
    const b = replaceColumns(start, [
      { id: 'T', title: 'T', position: 0, cards: [card('B'), card('A')] },
    ]);
    expect(layout(b)).toEqual({ T: ['B', 'A'], D: ['X'] });
    expectDense(b);
  });
});

describe('invariants', () => {
  it('never mutates its input (React Query compares references)', () => {
    const frozen = deepFreeze(board({ T: ['A', 'B', 'C'], D: ['X'] }));
    expect(() => {
      moveCard(frozen, 'A', 'D', 0);
      moveCard(frozen, 'C', 'T', 0);
      moveColumn(frozen, 'D', 0);
      addCard(frozen, 'T', card('N'));
      updateCard(frozen, { id: 'A', title: 'x' });
      removeCard(frozen, 'B');
      removeColumn(frozen, 'D');
      renameColumn(frozen, 'T', 'x');
    }).not.toThrow();
  });

  it('keeps every card exactly once and positions dense across 200 random moves', () => {
    // Seeded, so a failure replays identically.
    let seed = 42;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 2 ** 32;
      return seed / 2 ** 32;
    };
    const pick = <T>(xs: T[]) => xs[Math.floor(random() * xs.length)]!;

    let b = board({ A: ['1', '2', '3'], B: ['4', '5'], C: ['6', '7', '8', '9'] });
    const all = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

    for (let step = 0; step < 200; step++) {
      b = moveCard(b, pick(all), pick(['A', 'B', 'C']), Math.floor(random() * 7));
      expectDense(b);
      expect(
        b.columns
          .flatMap((c) => c.cards.map((k) => k.id))
          .sort()
          .join(),
      ).toBe(all.join());
    }
  });
});
