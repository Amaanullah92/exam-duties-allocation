// Staff API tests: create with a login account, validation, duplicates (409), 404s and filters.
// The shared Prisma client is mocked, as in the auth tests.
import bcrypt from 'bcrypt';
import request from 'supertest';
import { signToken } from '../../../core/auth';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';

jest.mock('../../../core/prisma', () => ({
  prisma: {
    staff: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    user: { findUnique: jest.fn() },
  },
}));

const db = prisma as unknown as {
  staff: Record<'findMany' | 'findUnique' | 'create' | 'update', jest.Mock>;
  user: { findUnique: jest.Mock };
};

const app = createApp();
const auth = `Bearer ${signToken({ userId: 1, role: 'COORDINATOR', staffId: null })}`;

const validBody = {
  code: ' t-014 ',
  name: 'Ms. Sara Ali',
  designation: 'Lecturer',
  department: 'Software Engineering',
  email: ' Sara.Ali@ExamDuties.local ',
  password: 'Initial@123',
};

function staffRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 14,
    userId: 30,
    code: 'T-014',
    name: 'Ms. Sara Ali',
    designation: 'Lecturer',
    department: 'Software Engineering',
    maxDuties: 8,
    maxPerDay: 2,
    active: true,
    user: { email: 'sara.ali@examduties.local' },
    ...overrides,
  };
}

// Answers findUnique by id or by code, the two ways the service looks staff up.
function staffInDatabase(rows: ReturnType<typeof staffRow>[]) {
  db.staff.findUnique.mockImplementation(({ where }) =>
    Promise.resolve(rows.find((r) => r.id === where.id || r.code === where.code) ?? null),
  );
}

function errorPaths(res: request.Response): string[] {
  return res.body.error.details.map((d: { path: string }) => d.path);
}

beforeEach(() => {
  jest.resetAllMocks();
  db.staff.findUnique.mockResolvedValue(null);
  db.user.findUnique.mockResolvedValue(null);
});

describe('POST /api/staff', () => {
  it('creates the staff member and a STAFF login with a hashed password', async () => {
    db.staff.create.mockResolvedValue(staffRow());

    const res = await request(app).post('/api/staff').set('Authorization', auth).send(validBody);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: 14,
      code: 'T-014',
      name: 'Ms. Sara Ali',
      designation: 'Lecturer',
      department: 'Software Engineering',
      maxDuties: 8,
      maxPerDay: 2,
      active: true,
      email: 'sara.ali@examduties.local',
    });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');

    // One nested create writes both rows in one transaction.
    const { data } = db.staff.create.mock.calls[0][0];
    expect(data).toMatchObject({ code: 'T-014', maxDuties: 8, maxPerDay: 2 });
    expect(data.user.create).toMatchObject({ email: 'sara.ali@examduties.local', role: 'STAFF' });
    expect(data.user.create.passwordHash).not.toBe(validBody.password);
    await expect(bcrypt.compare(validBody.password, data.user.create.passwordHash)).resolves.toBe(
      true,
    );
  });

  it('applies the default limits of 8 duties and 2 per day', async () => {
    db.staff.create.mockResolvedValue(staffRow());
    await request(app).post('/api/staff').set('Authorization', auth).send(validBody);

    expect(db.staff.create.mock.calls[0][0].data).toMatchObject({ maxDuties: 8, maxPerDay: 2 });
  });

  it('rejects maxPerDay above maxDuties', async () => {
    const res = await request(app)
      .post('/api/staff')
      .set('Authorization', auth)
      .send({ ...validBody, maxDuties: 2, maxPerDay: 3 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(errorPaths(res)).toEqual(['maxPerDay']);
    expect(db.staff.create).not.toHaveBeenCalled();
  });

  it.each([
    ['zero maxDuties', { maxDuties: 0 }, 'maxDuties'],
    ['negative maxPerDay', { maxPerDay: -1 }, 'maxPerDay'],
    ['fractional maxDuties', { maxDuties: 2.5 }, 'maxDuties'],
    ['bad email', { email: 'not-an-email' }, 'email'],
    ['short password', { password: 'short' }, 'password'],
    ['password over 72 bytes', { password: 'x'.repeat(73) }, 'password'],
    ['blank name', { name: '   ' }, 'name'],
  ])('rejects %s', async (_label, change, path) => {
    const res = await request(app)
      .post('/api/staff')
      .set('Authorization', auth)
      .send({ ...validBody, ...change });

    expect(res.status).toBe(400);
    expect(errorPaths(res)).toContain(path);
    expect(db.staff.create).not.toHaveBeenCalled();
  });

  it('lists every missing field', async () => {
    const res = await request(app).post('/api/staff').set('Authorization', auth).send({});

    expect(res.status).toBe(400);
    expect(errorPaths(res)).toEqual(
      expect.arrayContaining(['code', 'name', 'designation', 'department', 'email', 'password']),
    );
  });

  it('returns 409 for a staff code that is already used', async () => {
    staffInDatabase([staffRow({ name: 'Mr. Existing' })]);

    const res = await request(app).post('/api/staff').set('Authorization', auth).send(validBody);

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'CONFLICT',
      message: 'Staff code T-014 is already used by Mr. Existing',
    });
    expect(db.staff.create).not.toHaveBeenCalled();
  });

  it('returns 409 for an email that is already used', async () => {
    db.user.findUnique.mockResolvedValue({ id: 99, email: 'sara.ali@examduties.local' });

    const res = await request(app).post('/api/staff').set('Authorization', auth).send(validBody);

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe(
      'Email sara.ali@examduties.local is already used by another account',
    );
  });

  it('returns 409 when the database unique index catches a duplicate', async () => {
    db.staff.create.mockRejectedValue(Object.assign(new Error('Unique'), { code: 'P2002' }));

    const res = await request(app).post('/api/staff').set('Authorization', auth).send(validBody);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('ignores fields that cannot be set on create, like active', async () => {
    db.staff.create.mockResolvedValue(staffRow());
    await request(app)
      .post('/api/staff')
      .set('Authorization', auth)
      .send({ ...validBody, active: false });

    expect(db.staff.create.mock.calls[0][0].data).not.toHaveProperty('active');
  });
});

describe('GET /api/staff', () => {
  it('passes search and active filters to the database', async () => {
    db.staff.findMany.mockResolvedValue([staffRow()]);

    const res = await request(app)
      .get('/api/staff?search=sara&active=true')
      .set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    const { where } = db.staff.findMany.mock.calls[0][0];
    expect(where.active).toBe(true);
    expect(where.OR).toHaveLength(3);
    expect(where.OR[0]).toEqual({ name: { contains: 'sara', mode: 'insensitive' } });
  });

  it('returns everyone when no filter is given', async () => {
    db.staff.findMany.mockResolvedValue([]);

    await request(app).get('/api/staff').set('Authorization', auth);

    expect(db.staff.findMany.mock.calls[0][0].where).toEqual({});
  });

  it('rejects an active filter that is not true or false', async () => {
    const res = await request(app).get('/api/staff?active=maybe').set('Authorization', auth);

    expect(res.status).toBe(400);
    expect(errorPaths(res)).toEqual(['active']);
  });
});

describe('GET /api/staff/:id', () => {
  it('returns one staff member', async () => {
    staffInDatabase([staffRow()]);

    const res = await request(app).get('/api/staff/14').set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.code).toBe('T-014');
  });

  it('returns 404 for an unknown id', async () => {
    const res = await request(app).get('/api/staff/999').set('Authorization', auth);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 400 for an id that is not a number', async () => {
    const res = await request(app).get('/api/staff/abc').set('Authorization', auth);

    expect(res.status).toBe(400);
    expect(errorPaths(res)).toEqual(['id']);
  });
});

describe('PATCH /api/staff/:id', () => {
  it('rejects a maxPerDay above the stored maxDuties', async () => {
    staffInDatabase([staffRow({ maxDuties: 3 })]);

    const res = await request(app)
      .patch('/api/staff/14')
      .set('Authorization', auth)
      .send({ maxPerDay: 4 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(errorPaths(res)).toEqual(['maxPerDay']);
    expect(db.staff.update).not.toHaveBeenCalled();
  });

  it('updates the login email together with the staff row', async () => {
    staffInDatabase([staffRow()]);
    db.staff.update.mockResolvedValue(staffRow({ user: { email: 'new@examduties.local' } }));

    const res = await request(app)
      .patch('/api/staff/14')
      .set('Authorization', auth)
      .send({ email: 'New@ExamDuties.local', maxDuties: 10 });

    expect(res.status).toBe(200);
    expect(res.body.email).toBe('new@examduties.local');
    expect(db.staff.update.mock.calls[0][0].data).toEqual({
      maxDuties: 10,
      user: { update: { email: 'new@examduties.local' } },
    });
  });

  it('lets a staff member keep their own code', async () => {
    staffInDatabase([staffRow()]);
    db.staff.update.mockResolvedValue(staffRow());

    const res = await request(app)
      .patch('/api/staff/14')
      .set('Authorization', auth)
      .send({ code: 'T-014' });

    expect(res.status).toBe(200);
  });

  it("returns 409 when the new code is another staff member's", async () => {
    staffInDatabase([staffRow(), staffRow({ id: 15, code: 'T-015', name: 'Mr. Other' })]);

    const res = await request(app)
      .patch('/api/staff/14')
      .set('Authorization', auth)
      .send({ code: 'T-015' });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('Staff code T-015 is already used by Mr. Other');
  });

  it("returns 409 when the new email is another user's", async () => {
    staffInDatabase([staffRow()]);
    db.user.findUnique.mockResolvedValue({ id: 1, email: 'coordinator@examduties.local' });

    const res = await request(app)
      .patch('/api/staff/14')
      .set('Authorization', auth)
      .send({ email: 'coordinator@examduties.local' });

    expect(res.status).toBe(409);
  });

  it('returns 404 for an unknown id', async () => {
    const res = await request(app)
      .patch('/api/staff/999')
      .set('Authorization', auth)
      .send({ name: 'Someone' });

    expect(res.status).toBe(404);
  });
});

describe('deactivate and reactivate', () => {
  it('deactivates a staff member', async () => {
    staffInDatabase([staffRow()]);
    db.staff.update.mockResolvedValue(staffRow({ active: false }));

    const res = await request(app).post('/api/staff/14/deactivate').set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(false);
    expect(db.staff.update.mock.calls[0][0].data).toEqual({ active: false });
  });

  it('reactivates a staff member', async () => {
    staffInDatabase([staffRow({ active: false })]);
    db.staff.update.mockResolvedValue(staffRow({ active: true }));

    const res = await request(app).post('/api/staff/14/reactivate').set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(db.staff.update.mock.calls[0][0].data).toEqual({ active: true });
  });

  it('returns 404 for an unknown id', async () => {
    const res = await request(app).post('/api/staff/999/deactivate').set('Authorization', auth);

    expect(res.status).toBe(404);
    expect(db.staff.update).not.toHaveBeenCalled();
  });
});
