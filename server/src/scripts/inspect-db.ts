import { prisma } from '../lib/prisma';

/**
 * Read-only summary of accounts, sessions and boards. Exists because Prisma
 * Studio cannot talk to `prisma dev` (PGlite rejects its named prepared
 * statements); on real Postgres use `npm run db:studio`.
 */

const line = (char = '=') => console.log(char.repeat(78));

async function main() {
  const now = new Date();

  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'asc' },
    select: {
      email: true,
      name: true,
      createdAt: true,
      _count: { select: { ownedBoards: true, memberships: true } },
      // With stateless access tokens, a live refresh token is the session.
      refreshTokens: {
        where: { revokedAt: null, expiresAt: { gt: now } },
        select: { createdAt: true, expiresAt: true },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  console.log(`\nUSERS (${users.length})`);
  line();
  for (const user of users) {
    const sessions = user.refreshTokens.length;
    console.log(
      [
        user.email.padEnd(36).slice(0, 36),
        user.name.padEnd(14).slice(0, 14),
        `boards ${String(user._count.ownedBoards).padStart(2)}`,
        `member of ${String(user._count.memberships).padStart(2)}`,
        sessions > 0 ? `SIGNED IN (${sessions} session${sessions === 1 ? '' : 's'})` : 'signed out',
      ].join('  '),
    );
    const last = user.refreshTokens[0];
    if (last) {
      console.log(
        `  newest session ${last.createdAt.toISOString()}, valid until ${last.expiresAt.toISOString()}`,
      );
    }
  }

  const [issued, revoked, expired] = await Promise.all([
    prisma.refreshToken.count(),
    prisma.refreshToken.count({ where: { revokedAt: { not: null } } }),
    prisma.refreshToken.count({ where: { revokedAt: null, expiresAt: { lte: now } } }),
  ]);

  console.log('\nREFRESH TOKENS');
  line();
  console.log(`issued  ${String(issued).padStart(4)}`);
  console.log(`revoked ${String(revoked).padStart(4)}   rotated on refresh, or signed out`);
  console.log(`expired ${String(expired).padStart(4)}`);
  console.log(`live    ${String(issued - revoked - expired).padStart(4)}   open sessions`);

  const boards = await prisma.board.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      title: true,
      createdAt: true,
      owner: { select: { email: true } },
      _count: { select: { columns: true, memberships: true } },
      columns: { select: { _count: { select: { cards: true } } } },
    },
  });

  console.log(`\nBOARDS (${boards.length})`);
  line();
  for (const board of boards) {
    const cards = board.columns.reduce((sum, column) => sum + column._count.cards, 0);
    console.log(
      [
        board.title.padEnd(26).slice(0, 26),
        `owner ${board.owner.email.padEnd(34).slice(0, 34)}`,
        `columns ${String(board._count.columns).padStart(2)}`,
        `cards ${String(cards).padStart(3)}`,
        `members ${board._count.memberships}`,
      ].join('  '),
    );
  }
  console.log();
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
