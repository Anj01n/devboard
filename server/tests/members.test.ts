import {
  api,
  bearer,
  createBoard,
  createUserDirect,
  inviteMember,
  removeMember,
  type DirectUser,
} from './helpers/api';
import { resetDatabase } from './helpers/db';

let owner: DirectUser;
let member: DirectUser;
let outsider: DirectUser;
let boardId: string;

beforeEach(async () => {
  await resetDatabase();
  [owner, member, outsider] = await Promise.all([
    createUserDirect('owner'),
    createUserDirect('member'),
    createUserDirect('outsider'),
  ]);
  boardId = await createBoard(owner.token, 'Team board');
});

const getBoard = (token: string) => api().get(`/api/boards/${boardId}`).set(bearer(token));
const listMembers = (token: string) =>
  api().get(`/api/boards/${boardId}/members`).set(bearer(token));

describe('inviting', () => {
  it('gives an invited user access to the board', async () => {
    await getBoard(member.token).expect(404);

    const res = await inviteMember(owner.token, boardId, member.email).expect(201);
    expect(res.body).toMatchObject({ member: { userId: member.id, role: 'MEMBER' } });

    await getBoard(member.token).expect(200);
  });

  it('matches the email the way login does', async () => {
    await inviteMember(owner.token, boardId, member.email.toUpperCase()).expect(201);
  });

  it('answers 404 for an email nobody registered', async () => {
    const res = await inviteMember(owner.token, boardId, 'nobody@test.local').expect(404);
    expect(res.body.error.message).toBe('No user with that email');
  });

  it('answers 409 for someone who is already a member', async () => {
    await inviteMember(owner.token, boardId, member.email).expect(201);
    await inviteMember(owner.token, boardId, member.email).expect(409);
  });

  it('answers 409 when the owner invites themselves', async () => {
    await inviteMember(owner.token, boardId, owner.email).expect(409);
  });

  it('is owner-only', async () => {
    await inviteMember(owner.token, boardId, member.email).expect(201);
    await inviteMember(member.token, boardId, outsider.email).expect(403);
  });

  it('looks like a missing board to a non-member', async () => {
    await inviteMember(outsider.token, boardId, member.email).expect(404);
  });

  it('rejects a body that is not an email', async () => {
    await inviteMember(owner.token, boardId, 'not-an-email').expect(400);
  });
});

describe('invite rate limit', () => {
  it('stops one user after 20 invites in the window', async () => {
    for (let i = 0; i < 20; i++) {
      await inviteMember(owner.token, boardId, `probe-${i}@test.local`).expect(404);
    }

    const res = await inviteMember(owner.token, boardId, member.email).expect(429);
    expect(res.body.error.code).toBe('rate_limited');
    expect(res.headers['ratelimit']).toBeDefined();
  });

  it('counts per user, not globally', async () => {
    for (let i = 0; i < 20; i++) {
      await inviteMember(owner.token, boardId, `probe-${i}@test.local`).expect(404);
    }

    const otherBoard = await createBoard(outsider.token, 'Other board');
    await inviteMember(outsider.token, otherBoard, member.email).expect(201);
  });
});

describe('listing', () => {
  it('shows the owner first, to any member', async () => {
    await inviteMember(owner.token, boardId, member.email).expect(201);

    const res = await listMembers(member.token).expect(200);
    const members = res.body.members as Array<{ userId: string; role: string }>;
    expect(members.map((m) => [m.userId, m.role])).toEqual([
      [owner.id, 'OWNER'],
      [member.id, 'MEMBER'],
    ]);
  });

  it('is hidden from non-members', async () => {
    await listMembers(outsider.token).expect(404);
  });
});

describe('removing', () => {
  beforeEach(async () => {
    await inviteMember(owner.token, boardId, member.email).expect(201);
  });

  it('takes access away immediately', async () => {
    await removeMember(owner.token, boardId, member.id).expect(204);
    await getBoard(member.token).expect(404);
  });

  it('lets a member leave', async () => {
    await removeMember(member.token, boardId, member.id).expect(204);
    await getBoard(member.token).expect(404);
  });

  it('does not let a member remove someone else', async () => {
    await inviteMember(owner.token, boardId, outsider.email).expect(201);
    await removeMember(member.token, boardId, outsider.id).expect(403);
    await removeMember(member.token, boardId, owner.id).expect(403);
  });

  it('never removes the owner', async () => {
    await removeMember(owner.token, boardId, owner.id).expect(409);
    await getBoard(owner.token).expect(200);
  });

  it('answers 404 for a user who is not a member', async () => {
    await removeMember(owner.token, boardId, outsider.id).expect(404);
  });

  it('rejects a malformed user id', async () => {
    await removeMember(owner.token, boardId, 'not-a-uuid').expect(400);
  });
});
