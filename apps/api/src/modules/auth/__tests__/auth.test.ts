// Auth API tests: login, /me, token checks and role checks (V9). The shared Prisma client is mocked.
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { signToken } from '../../../core/auth';
import { createApp } from '../../../core/app';
import { config } from '../../../core/config';
import { prisma } from '../../../core/prisma';

jest.mock('../../../core/prisma', () => ({
  prisma: { user: { findUnique: jest.fn() } },
}));

const findUnique = prisma.user.findUnique as unknown as jest.Mock;
const app = createApp();

const PASSWORD = 'Staff@123';
let passwordHash: string;

const coordinatorToken = () => signToken({ userId: 1, role: 'COORDINATOR', staffId: null });
const staffToken = () => signToken({ userId: 2, role: 'STAFF', staffId: 7 });

function staffUser(overrides: { active?: boolean } = {}) {
  return {
    id: 2,
    email: 't001@examduties.local',
    role: 'STAFF',
    passwordHash,
    createdAt: new Date(),
    staff: { id: 7, name: 'Dr. Ayesha Siddiqui', active: overrides.active ?? true },
  };
}

function coordinatorUser() {
  return {
    id: 1,
    email: 'coordinator@examduties.local',
    role: 'COORDINATOR',
    passwordHash,
    createdAt: new Date(),
    staff: null,
  };
}

beforeAll(async () => {
  passwordHash = await bcrypt.hash(PASSWORD, 4); // low cost keeps tests fast
});

beforeEach(() => {
  findUnique.mockReset();
});

describe('POST /api/auth/login', () => {
  it('returns a token carrying userId, role and staffId with an 8 hour expiry', async () => {
    findUnique.mockResolvedValue(staffUser());

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: ' T001@ExamDuties.local ', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: 2,
      email: 't001@examduties.local',
      role: 'STAFF',
      staffId: 7,
      name: 'Dr. Ayesha Siddiqui',
    });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: 't001@examduties.local' } }),
    );

    const payload = jwt.verify(res.body.token, config.JWT_SECRET) as jwt.JwtPayload;
    expect(payload).toMatchObject({ userId: 2, role: 'STAFF', staffId: 7 });
    expect(payload.exp! - payload.iat!).toBe(8 * 60 * 60);
  });

  it('gives the coordinator a null staffId', async () => {
    findUnique.mockResolvedValue(coordinatorUser());

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'coordinator@examduties.local', password: PASSWORD });

    expect(res.status).toBe(200);
    const payload = jwt.decode(res.body.token) as jwt.JwtPayload;
    expect(payload).toMatchObject({ userId: 1, role: 'COORDINATOR', staffId: null });
  });

  it('rejects a wrong password with a generic error', async () => {
    findUnique.mockResolvedValue(staffUser());

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 't001@examduties.local', password: 'wrong' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
    });
  });

  it('gives an unknown email exactly the same response as a wrong password', async () => {
    findUnique.mockResolvedValue(staffUser());
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 't001@examduties.local', password: 'wrong' });

    findUnique.mockResolvedValue(null);
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@examduties.local', password: 'wrong' });

    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it('rejects an invalid body with field details and never reaches the database', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['email', 'password']));
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('rejects a body that is not valid JSON', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('refuses a deactivated staff account after a correct password', async () => {
    findUnique.mockResolvedValue(staffUser({ active: false }));

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 't001@examduties.local', password: PASSWORD });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
  });
});

describe('GET /api/auth/me', () => {
  it('returns the logged-in user', async () => {
    findUnique.mockResolvedValue(staffUser());

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${staffToken()}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: 2, role: 'STAFF', staffId: 7 });
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('returns 401 for a malformed token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer not.a.token');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('returns 401 for a token signed with another secret', async () => {
    const forged = jwt.sign(
      { userId: 1, role: 'COORDINATOR', staffId: null },
      'some-other-secret-value',
    );

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${forged}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('returns 401 for an expired token', async () => {
    const nineHoursAgo = Math.floor(Date.now() / 1000) - 9 * 60 * 60;
    const expired = jwt.sign(
      { userId: 2, role: 'STAFF', staffId: 7, iat: nineHoursAgo, exp: nineHoursAgo + 8 * 60 * 60 },
      config.JWT_SECRET,
    );

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('returns 401 when the user behind a valid token was removed', async () => {
    findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${staffToken()}`);

    expect(res.status).toBe(401);
  });
});

describe('role checks (V9)', () => {
  it('returns 403 when staff calls a coordinator route', async () => {
    const res = await request(app)
      .get('/api/auth/check/coordinator')
      .set('Authorization', `Bearer ${staffToken()}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('lets the coordinator call a coordinator route', async () => {
    const res = await request(app)
      .get('/api/auth/check/coordinator')
      .set('Authorization', `Bearer ${coordinatorToken()}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, role: 'COORDINATOR' });
  });

  it('returns 403 when the coordinator calls a staff-only route', async () => {
    const res = await request(app)
      .get('/api/auth/check/staff')
      .set('Authorization', `Bearer ${coordinatorToken()}`);

    expect(res.status).toBe(403);
  });

  it('lets staff call a staff route', async () => {
    const res = await request(app)
      .get('/api/auth/check/staff')
      .set('Authorization', `Bearer ${staffToken()}`);

    expect(res.status).toBe(200);
  });

  it('returns 401, not 403, when no token is sent to a role route', async () => {
    const res = await request(app).get('/api/auth/check/coordinator');

    expect(res.status).toBe(401);
  });
});
