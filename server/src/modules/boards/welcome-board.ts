import type { Prisma } from '../../generated/prisma/client';
import { recordActivities } from '../activity/activity.service';

/*
 * The board every new account starts with. Ordinary rows with no special flag:
 * it can be renamed, shared and deleted like any other board, and each card
 * teaches one feature by being a working example of it.
 */
const WELCOME_BOARD = {
  title: 'Welcome to DevBoard',
  columns: [
    {
      title: 'To do',
      cards: [
        {
          title: 'Drag me to another column →',
          description:
            'Grab a card anywhere and drop it where it belongs. The new place is saved, and everyone on the board sees the move as it happens.\n\nWith a keyboard: Tab to the dots in the corner of a card, press Space, move it with the arrow keys and press Space again to drop it.',
        },
        {
          title: 'Click to open details',
          description:
            'This is the description of a card. Keep notes, links or a definition of done here.\n\nChange the title or this text and press Save.',
        },
        {
          title: 'Invite your team with the Members button',
          description:
            'Members is in the top right corner. Add people by the email they signed up with, and you will see each other’s changes live.',
        },
        {
          title: 'Done exploring? Delete this board from the ••• menu',
          description: null,
        },
      ],
    },
    {
      title: 'In progress',
      cards: [
        {
          title: 'Add a card of your own with the + above',
          description: null,
        },
        {
          title: 'See how work is moving in the Analytics tab',
          description:
            'Analytics counts the cards in each column and shows what was created and completed day by day. A card counts as completed when it is moved into the last column.',
        },
      ],
    },
    {
      title: 'Done',
      cards: [{ title: 'Create your DevBoard account', description: null }],
    },
  ],
};

/**
 * Takes the transaction client, not `prisma`: the board must appear together
 * with the account it belongs to, so it can only be created inside that
 * transaction.
 */
export async function createWelcomeBoard(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<string> {
  const board = await tx.board.create({
    data: {
      title: WELCOME_BOARD.title,
      ownerId: userId,
      memberships: { create: { userId, role: 'OWNER' } },
      columns: {
        create: WELCOME_BOARD.columns.map((column, columnPosition) => ({
          title: column.title,
          position: columnPosition,
          cards: {
            create: column.cards.map((card, position) => ({ ...card, position })),
          },
        })),
      },
    },
    select: {
      id: true,
      columns: {
        select: { id: true, title: true, cards: { select: { id: true, title: true } } },
      },
    },
  });

  // Like any other card, these get a history, so Analytics is not empty either.
  await recordActivities(
    tx,
    { boardId: board.id, actorId: userId },
    board.columns.flatMap((column) =>
      column.cards.map((card) => ({ type: 'CARD_CREATED' as const, card, to: column })),
    ),
  );

  return board.id;
}
