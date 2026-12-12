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

interface ActivityEntry {
  type: ActivityType;
  card: Ref;
  from?: Ref;
  to?: Ref;
}

export type ActivityInput = ActivityContext & ActivityEntry;

/**
 * Takes the transaction client, not `prisma`, so an event can only be written
 * inside the transaction of the change it describes: both commit or neither.
 * Titles are copied in so the history survives the card or column being deleted.
 */
export async function recordActivities(
  tx: Prisma.TransactionClient,
  { boardId, actorId }: ActivityContext,
  entries: ActivityEntry[],
): Promise<void> {
  const actor = await tx.user.findUniqueOrThrow({
    where: { id: actorId },
    select: { name: true },
  });

  await tx.activityEvent.createMany({
    data: entries.map(({ type, card, from, to }) => ({
      type,
      boardId,
      actorId,
      actorName: actor.name,
      cardId: card.id,
      cardTitle: card.title,
      fromColumnId: from?.id ?? null,
      fromColumnTitle: from?.title ?? null,
      toColumnId: to?.id ?? null,
      toColumnTitle: to?.title ?? null,
    })),
  });
}

export function recordActivity(tx: Prisma.TransactionClient, input: ActivityInput): Promise<void> {
  return recordActivities(tx, input, [input]);
}
