import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { prisma } from '../src/lib/prisma';
import {
  api,
  bearer,
  PASSWORD,
  readRefreshCookie,
  registerUser,
  uniqueEmail,
  type TestUser,
} from './helpers/api';
import { resetDatabase } from './helpers/db';

beforeEach(resetDatabase);

describe('register', () => {
  it('returns an access token, never the password hash or the refresh token', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ email: uniqueEmail('a'), password: PASSWORD, name: 'Alice' })
      .expect(201);

    const cookie = readRefreshCookie(res);
    const serialized = JSON.stringify(res.body);

    expect(typeof res.body.accessToken).toBe('string');
    expect(serialized).not.toContain('passwordHash');
    expect(cookie).not.toBeNull();
    expect(serialized).not.toContain(cookie!.pair.split('=')[1]);
  });

  it('sets the refresh cookie httpOnly, SameSite=Lax and scoped to /api/auth', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ email: uniqueEmail('a'), password: PASSWORD, name: 'Alice' })
      .expect(201);

    const raw = readRefreshCookie(res)!.raw;
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/SameSite=Lax/i);
    expect(raw).toMatch(/Path=\/api\/auth/i);
  });

  it('stores a bcrypt hash, not the password', async () => {
    const user = await registerUser('alice');
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

    expect(row.passwordHash).not.toBe(PASSWORD);
    expect(row.passwordHash).toMatch(/^\$2b\$12\$/);
    await expect(bcrypt.compare(PASSWORD, row.passwordHash)).resolves.toBe(true);
  });

  it('rejects a duplicate email regardless of case, via the unique index', async () => {
    const user = await registerUser('alice');

    await api()
      .post('/api/auth/register')
      .send({ email: user.email.toUpperCase(), password: PASSWORD, name: 'Impostor' })
      .expect(409);
  });

  it('reports every invalid field at once', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: 'short', name: '' })
      .expect(400);

    const paths = (res.body.error.details as Array<{ path: string }>).map((d) => d.path).sort();
    expect(paths).toEqual(['email', 'name', 'password']);
  });
});

describe('login and user enumeration', () => {
  let user: TestUser;
  beforeEach(async () => {
    user = await registerUser('alice');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('answers a wrong password and an unknown email with the same response', async () => {
    const wrongPassword = await api()
      .post('/api/auth/login')
      .send({ email: user.email, password: 'wrong password' })
      .expect(401);
    const unknownEmail = await api()
      .post('/api/auth/login')
      .send({ email: uniqueEmail('nobody'), password: 'wrong password' })
      .expect(401);

    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  /**
   * The deterministic half of the timing defence: an unknown email must still
   * cost a full bcrypt comparison. If someone "optimises" the dummy-hash compare
   * away, this fails regardless of how noisy the machine is.
   */
  it('still runs a bcrypt comparison when the email does not exist', async () => {
    const compare = jest.spyOn(bcrypt, 'compare');

    await api()
      .post('/api/auth/login')
      .send({ email: uniqueEmail('nobody'), password: 'whatever' })
      .expect(401);

    expect(compare).toHaveBeenCalledTimes(1);
  });

  /**
   * The observable half: what an attacker would actually measure. Medians of
   * several runs keep scheduler noise from making this flaky, and the bounds are
   * wide on purpose — without the dummy hash the ratio collapses to ~0.01, far
   * outside them.
   */
  it('takes comparable time for unknown emails and wrong passwords', async () => {
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
    const timeLogin = async (email: string) => {
      const start = performance.now();
      await api().post('/api/auth/login').send({ email, password: 'wrong password' });
      return performance.now() - start;
    };

    const known: number[] = [];
    const unknown: number[] = [];
    for (let i = 0; i < 5; i++) {
      known.push(await timeLogin(user.email));
      unknown.push(await timeLogin(uniqueEmail('nobody')));
    }

    const ratio = median(unknown) / median(known);
    expect(ratio).toBeGreaterThan(0.5);
    expect(ratio).toBeLessThan(2);
  });

  it('logs in with the right password', async () => {
    const res = await api()
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);

    expect(res.body.user.id).toBe(user.id);
    expect(readRefreshCookie(res)).not.toBeNull();
  });
});

describe('requireAuth guard', () => {
  it('rejects a missing token', async () => {
    await api().get('/api/auth/me').expect(401);
  });

  it('rejects a forged token', async () => {
    await api().get('/api/auth/me').set(bearer('garbage.token.here')).expect(401);
  });

  it('rejects a token signed with the refresh secret instead of the access one', async () => {
    // A refresh token is a validly signed JWT too — just not for this purpose.
    const user = await registerUser('alice');
    const refreshJwt = user.refreshCookie.split('=')[1]!;
    await api().get('/api/auth/me').set(bearer(refreshJwt)).expect(401);
  });

  it('accepts a valid access token', async () => {
    const user = await registerUser('alice');
    const res = await api().get('/api/auth/me').set(bearer(user.token)).expect(200);
    expect(res.body.user.email).toBe(user.email);
  });
});

describe('refresh token rotation', () => {
  const refresh = (cookie: string) => api().post('/api/auth/refresh').set('Cookie', cookie);

  it('stores only a SHA-256 of the token, never the token itself', async () => {
    const user = await registerUser('alice');
    const raw = user.refreshCookie.split('=')[1]!;
    const rows = await prisma.refreshToken.findMany({ where: { userId: user.id } });

    expect(rows).toHaveLength(1);
    expect(rows[0]!.tokenHash).not.toBe(raw);
    expect(rows[0]!.tokenHash).toBe(crypto.createHash('sha256').update(raw).digest('hex'));
  });

  it('issues a new refresh token and a working access token', async () => {
    const user = await registerUser('alice');

    const res = await refresh(user.refreshCookie).expect(200);
    const next = readRefreshCookie(res)!.pair;

    expect(next).not.toBe(user.refreshCookie);
    await api().get('/api/auth/me').set(bearer(res.body.accessToken)).expect(200);
  });

  it('makes each refresh token single-use', async () => {
    const user = await registerUser('alice');
    await refresh(user.refreshCookie).expect(200);
    await refresh(user.refreshCookie).expect(401);
  });

  /**
   * The stolen-token scenario. An attacker replays a token the legitimate
   * client has already rotated. The server cannot tell victim from thief, so it
   * revokes the whole family — including the successor the real client holds.
   */
  it('on reuse of a rotated token, revokes every session of that user', async () => {
    const user = await registerUser('alice');
    const stolen = user.refreshCookie;

    const legit = await refresh(stolen).expect(200);
    const legitSuccessor = readRefreshCookie(legit)!.pair;

    const replay = await refresh(stolen).expect(401);
    expect(replay.body.error.message).toMatch(/reuse/i);

    await refresh(legitSuccessor).expect(401);

    const live = await prisma.refreshToken.count({ where: { userId: user.id, revokedAt: null } });
    expect(live).toBe(0);
  });

  /**
   * The race the compare-and-set exists for. Two refreshes of the same token
   * arrive together; both may read it as unrevoked. Only one UPDATE can match
   * `revokedAt IS NULL`, so exactly one succeeds — one stolen token must never
   * become two live sessions.
   *
   * Needs a database where two connections are two sessions that can block on
   * each other's row locks. The local `prisma dev` server is not one (see
   * tests/setup/global-setup.ts), so there this is reported as skipped rather
   * than passing without having tested anything.
   */
  const itWithRealConcurrency = process.env['TEST_DB_REAL_CONCURRENCY'] === 'true' ? it : it.skip;

  itWithRealConcurrency(
    'lets only one of two concurrent refreshes of the same token succeed',
    async () => {
      const user = await registerUser('alice');

      const [a, b] = await Promise.all([refresh(user.refreshCookie), refresh(user.refreshCookie)]);

      expect([a.status, b.status].sort()).toEqual([200, 401]);
      const live = await prisma.refreshToken.count({ where: { userId: user.id, revokedAt: null } });
      expect(live).toBeLessThanOrEqual(1);
    },
  );

  it('rejects a request with no refresh cookie', async () => {
    await api().post('/api/auth/refresh').expect(401);
  });
});

describe('logout', () => {
  it('revokes the refresh token and clears the cookie', async () => {
    const user = await registerUser('alice');

    const res = await api().post('/api/auth/logout').set('Cookie', user.refreshCookie).expect(204);

    // Clearing a cookie = re-setting it already expired, with matching path.
    const cleared = readRefreshCookie(res)!.raw;
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/i);
    expect(cleared).toMatch(/Path=\/api\/auth/i);

    await api().post('/api/auth/refresh').set('Cookie', user.refreshCookie).expect(401);
  });
});
