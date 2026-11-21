import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../lib/prisma';

export const DAILY_WINDOW_DAYS = 14;
export const MEMBER_WINDOW_DAYS = 30;

type Db = Prisma.TransactionClient;

interface ColumnRow {
  id: string;
  title: string;
  cardCount: number;
}

interface DayRow {
  day: string;
  created: number;
  completed: number;
}

interface MemberRow {
  userId: string | null;
  name: string;
  events: number;
}

interface SummaryRow {
  createdLast7Days: number;
  completedLast7Days: number;
  activeMembersLast7Days: number;
}

/*
 * "Completed" means moved into the board's last column. COUNT(DISTINCT card_id)
 * keeps a card dragged into Done twice from counting twice. Days are UTC:
 * Prisma stores timestamps without a zone, in UTC.
 */

// Current state, so it reads the cards themselves; everything over time reads the log.
const columnsQuery = (db: Db, boardId: string) => db.$queryRaw<ColumnRow[]>`
  SELECT c.id, c.title, COUNT(card.id)::int AS "cardCount"
  FROM columns c
  LEFT JOIN cards card ON card.column_id = c.id
  WHERE c.board_id = ${boardId}
  GROUP BY c.id
  ORDER BY c.position`;

// generate_series supplies every day, so quiet days come back as zeros instead of gaps.
const dailyQuery = (db: Db, boardId: string, doneColumnId: string | null) => db.$queryRaw<DayRow[]>`
  SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
         COUNT(e.id) FILTER (WHERE e.type = 'CARD_CREATED')::int AS created,
         COUNT(DISTINCT e.card_id) FILTER (
           WHERE e.type = 'CARD_MOVED' AND e.to_column_id = ${doneColumnId}
         )::int AS completed
  FROM generate_series(
         date_trunc('day', now() AT TIME ZONE 'UTC') - make_interval(days => ${DAILY_WINDOW_DAYS - 1}::int),
         date_trunc('day', now() AT TIME ZONE 'UTC'),
         interval '1 day'
       ) AS d(day)
  LEFT JOIN activity_events e
         ON e.board_id = ${boardId}
        AND e.created_at >= d.day
        AND e.created_at < d.day + interval '1 day'
  GROUP BY d.day
  ORDER BY d.day`;

const membersQuery = (db: Db, boardId: string) => db.$queryRaw<MemberRow[]>`
  SELECT e.actor_id AS "userId", e.actor_name AS name, COUNT(*)::int AS events
  FROM activity_events e
  WHERE e.board_id = ${boardId}
    AND e.created_at >= now() AT TIME ZONE 'UTC' - make_interval(days => ${MEMBER_WINDOW_DAYS}::int)
  GROUP BY e.actor_id, e.actor_name
  ORDER BY events DESC, name
  LIMIT 10`;

const summaryQuery = (db: Db, boardId: string, doneColumnId: string | null) => db.$queryRaw<
  SummaryRow[]
>`
  SELECT COUNT(*) FILTER (WHERE e.type = 'CARD_CREATED')::int AS "createdLast7Days",
         COUNT(DISTINCT e.card_id) FILTER (
           WHERE e.type = 'CARD_MOVED' AND e.to_column_id = ${doneColumnId}
         )::int AS "completedLast7Days",
         COUNT(DISTINCT e.actor_id)::int AS "activeMembersLast7Days"
  FROM activity_events e
  WHERE e.board_id = ${boardId}
    AND e.created_at >= now() AT TIME ZONE 'UTC' - interval '7 days'`;

/** One REPEATABLE READ snapshot, so every number describes the same moment. */
export function getBoardAnalytics(boardId: string) {
  return prisma.$transaction(
    async (db) => {
      const columns = await columnsQuery(db, boardId);
      // With a single column there is nothing to move a card "into done".
      const doneColumn = columns.length > 1 ? (columns.at(-1) ?? null) : null;
      const doneColumnId = doneColumn?.id ?? null;

      const daily = await dailyQuery(db, boardId, doneColumnId);
      const members = await membersQuery(db, boardId);
      const [summary] = await summaryQuery(db, boardId, doneColumnId);

      const totalCards = columns.reduce((sum, column) => sum + column.cardCount, 0);

      return {
        doneColumn: doneColumn && { id: doneColumn.id, title: doneColumn.title },
        summary: {
          totalCards,
          openCards: totalCards - (doneColumn?.cardCount ?? 0),
          createdLast7Days: summary?.createdLast7Days ?? 0,
          completedLast7Days: summary?.completedLast7Days ?? 0,
          activeMembersLast7Days: summary?.activeMembersLast7Days ?? 0,
        },
        columns,
        daily,
        members,
      };
    },
    { isolationLevel: 'RepeatableRead' },
  );
}
