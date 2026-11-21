import type { Prisma } from '../../generated/prisma/client';
import { HttpError } from '../../lib/http-error';
import { isUniqueViolation, prisma } from '../../lib/prisma';
import type { InviteMemberInput } from './member.schema';

const memberSelect = {
  role: true,
  createdAt: true,
  user: { select: { id: true, name: true, email: true } },
} as const;

type MemberRow = Prisma.MembershipGetPayload<{ select: typeof memberSelect }>;

const toMember = ({ role, createdAt, user }: MemberRow) => ({
  userId: user.id,
  name: user.name,
  email: user.email,
  role,
  joinedAt: createdAt,
});

export type Member = ReturnType<typeof toMember>;

export async function listMembers(boardId: string): Promise<Member[]> {
  const rows = await prisma.membership.findMany({
    where: { boardId },
    // OWNER sorts first: Postgres orders enums by declaration, not alphabetically.
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    select: memberSelect,
  });
  return rows.map(toMember);
}

/**
 * Answering "no such user" tells the owner whether an email is registered.
 * Accepted trade-off for inviting by email; it is owner-only and rate-limited.
 */
export async function addMember(boardId: string, input: InviteMemberInput): Promise<Member> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (!user) throw HttpError.notFound('No user with that email');

  try {
    const row = await prisma.membership.create({
      data: { boardId, userId: user.id, role: 'MEMBER' },
      select: memberSelect,
    });
    return toMember(row);
  } catch (error) {
    if (isUniqueViolation(error)) throw HttpError.conflict('Already a member of this board');
    throw error;
  }
}

/** The owner's membership is never deleted here; a board always keeps its owner. */
export async function removeMember(boardId: string, userId: string): Promise<void> {
  const { count } = await prisma.membership.deleteMany({
    where: { boardId, userId, role: 'MEMBER' },
  });
  if (count === 1) return;

  const owner = await prisma.membership.findFirst({
    where: { boardId, userId, role: 'OWNER' },
    select: { id: true },
  });
  throw owner
    ? HttpError.conflict('The owner cannot leave the board')
    : HttpError.notFound('Member not found');
}
