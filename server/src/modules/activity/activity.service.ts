import type { ActivityType, Prisma } from '../../generated/prisma/client';

interface Ref {
  id: string;
  title: string;
}

/** Who is changing which board; the request layer knows it, services record it. */
export interface ActivityContext {
  boardId: string;
  actorId: string;
}

export interface ActivityInput extends ActivityContext {
  type: ActivityType;
  card: Ref;
  from?: Ref;
  to?: Ref;
}

/**
 * Takes the transaction client, not `prisma`, so an event can only be written
 * inside the transaction of the change it describes: both commit or neither.
 * Titles are copied in so the history survives the card or column being deleted.
 */
export async function recordActivity(
  tx: Prisma.TransactionClient,
  input: ActivityInput,
): Promise<void> {
  const actor = await tx.user.findUniqueOrThrow({
    where: { id: input.actorId },
    select: { name: true },
  });

  await tx.activityEvent.create({
    data: {
      type: input.type,
      boardId: input.boardId,
      actorId: input.actorId,
      actorName: actor.name,
      cardId: input.card.id,
      cardTitle: input.card.title,
      fromColumnId: input.from?.id ?? null,
      fromColumnTitle: input.from?.title ?? null,
      toColumnId: input.to?.id ?? null,
      toColumnTitle: input.to?.title ?? null,
    },
  });
}
