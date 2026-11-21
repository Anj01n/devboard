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

/*
 * Same dense-integer ordering as column.service.ts. Not generalised over a
 * Prisma delegate on purpose: sharing the code would erase the model types,
 * a bad trade in the code that reorders user data.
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
      // undefined leaves a field alone; null clears the description.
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
 * The guard proved access to the card's CURRENT board, but the target column
 * comes from the body. Looking it up scoped to `boardId` stops a member from
 * moving a card into another board's column by naming its id.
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
    // A card arriving from another column may land one past the end; within its
    // own column it already occupies a slot.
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
      await tx.card.updateMany({
        where: { columnId: sourceColumnId, position: { gt: from } },
        data: { position: { decrement: 1 } },
      });
      await tx.card.updateMany({
        where: { columnId: target.id, position: { gte: to } },
        data: { position: { increment: 1 } },
      });
      await tx.card.update({
        where: { id: cardId },
        data: { columnId: target.id, position: to },
      });
    }

    const affected = sameColumn ? [target.id] : [sourceColumnId, target.id];
    // Inline rather than a const: `as const` makes orderBy readonly, which
    // Prisma's types reject, and without it the return type widens.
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
