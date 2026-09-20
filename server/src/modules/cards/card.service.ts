import { prisma } from '../../lib/prisma';
import { HttpError } from '../../lib/http-error';
import type { CreateCardInput, MoveCardInput, UpdateCardInput } from './card.schema';

const cardSelect = {
  id: true,
  columnId: true,
  title: true,
  description: true,
  position: true,
} as const;

/**
 * Same dense-integer strategy as columns — see column.service.ts for why, and
 * for why (column_id, position) deliberately has no UNIQUE constraint.
 *
 * The two implementations are kept separate rather than generalised over a
 * Prisma delegate: a generic version would have to erase the model types to
 * share the code, and trading type safety for thirty saved lines is a bad deal
 * in the part of the system that reorders user data.
 */

export function createCard(columnId: string, input: CreateCardInput) {
  return prisma.$transaction(async (tx) => {
    const last = await tx.card.aggregate({
      where: { columnId },
      _max: { position: true },
    });

    return tx.card.create({
      data: {
        columnId,
        title: input.title,
        description: input.description ?? null,
        position: (last._max.position ?? -1) + 1,
      },
      select: cardSelect,
    });
  });
}

export function updateCard(cardId: string, input: UpdateCardInput) {
  return prisma.card.update({
    where: { id: cardId },
    data: {
      // `undefined` means "leave alone"; `null` means "clear it". Spreading
      // conditionally keeps those two cases apart — assigning `undefined`
      // directly would be ignored by Prisma, which is right, but writing it
      // explicitly makes the intent visible.
      ...(input.title !== undefined && { title: input.title }),
      ...(input.description !== undefined && { description: input.description }),
    },
    select: cardSelect,
  });
}

export async function deleteCard(cardId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const card = await tx.card.delete({
      where: { id: cardId },
      select: { columnId: true, position: true },
    });

    await tx.card.updateMany({
      where: { columnId: card.columnId, position: { gt: card.position } },
      data: { position: { decrement: 1 } },
    });
  });
}

/**
 * Moves a card to `position` inside `columnId`, possibly a different column.
 *
 * ── The security check that is easy to miss ────────────────────────────────
 *
 * `requireCardAccess` proved the caller belongs to the board the card is in
 * RIGHT NOW. The destination column, however, arrives in the request body —
 * so without a check, a member of board A could move their own card into a
 * column of board B simply by naming its id. That is the same IDOR as before,
 * smuggled through the body instead of the URL.
 *
 * Hence `boardId` is passed in from the guard and the target column is looked
 * up scoped to it. Not found, wrong board and nonexistent all collapse to the
 * same 404.
 */
export async function moveCard(cardId: string, boardId: string, input: MoveCardInput) {
  return prisma.$transaction(async (tx) => {
    const target = await tx.column.findFirst({
      where: { id: input.columnId, boardId },
      select: { id: true },
    });
    if (!target) throw HttpError.notFound('Column not found');

    const card = await tx.card.findUniqueOrThrow({
      where: { id: cardId },
      select: { columnId: true, position: true },
    });

    const from = card.position;
    const sourceColumnId = card.columnId;
    const sameColumn = sourceColumnId === target.id;

    const cardsInTarget = await tx.card.count({ where: { columnId: target.id } });
    // Within a column the card already occupies a slot, so the last valid index
    // is count-1. Arriving from another column it becomes an extra element, so
    // it may land at index `count` — appending to the end.
    const to = Math.min(input.position, sameColumn ? cardsInTarget - 1 : cardsInTarget);

    if (sameColumn) {
      if (to !== from) {
        if (to > from) {
          await tx.card.updateMany({
            where: { columnId: sourceColumnId, position: { gt: from, lte: to } },
            data: { position: { decrement: 1 } },
          });
        } else {
          await tx.card.updateMany({
            where: { columnId: sourceColumnId, position: { gte: to, lt: from } },
            data: { position: { increment: 1 } },
          });
        }
        await tx.card.update({ where: { id: cardId }, data: { position: to } });
      }
    } else {
      // Close the gap the card leaves behind...
      await tx.card.updateMany({
        where: { columnId: sourceColumnId, position: { gt: from } },
        data: { position: { decrement: 1 } },
      });
      // ...open one where it lands...
      await tx.card.updateMany({
        where: { columnId: target.id, position: { gte: to } },
        data: { position: { increment: 1 } },
      });
      // ...and put it there.
      await tx.card.update({
        where: { id: cardId },
        data: { columnId: target.id, position: to },
      });
    }

    // Return the authoritative state of the affected columns so the client can
    // replace its optimistic guess instead of trying to reproduce the shift.
    const affected = sameColumn ? [target.id] : [sourceColumnId, target.id];
    // Select written inline rather than hoisted to a const: `as const` would
    // make the nested orderBy array readonly, which Prisma's generated types
    // reject, and dropping `as const` would widen `true` to `boolean` and lose
    // the precise return type.
    return tx.column.findMany({
      where: { id: { in: affected } },
      orderBy: { position: 'asc' },
      select: {
        id: true,
        title: true,
        position: true,
        cards: {
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
          select: cardSelect,
        },
      },
    });
  });
}

export async function getCard(cardId: string) {
  const card = await prisma.card.findUnique({ where: { id: cardId }, select: cardSelect });
  if (!card) throw HttpError.notFound('Card not found');
  return card;
}
