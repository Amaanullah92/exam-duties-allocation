// Unavailability API tests: the three input modes all become date + minute ranges.
import request from 'supertest';
import { signToken } from '../../../core/auth';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';

jest.mock('../../../core/prisma', () => ({
  prisma: {
    staff: { findUnique: jest.fn() },
    examSession: { findMany: jest.fn() },
    unavailability: { findMany: jest.fn(), createManyAndReturn: jest.fn(), deleteMany: jest.fn() },
  },
}));

const db = prisma as unknown as {
  staff: { findUnique: jest.Mock };
  examSession: { findMany: jest.Mock };
  unavailability: Record<'findMany' | 'createManyAndReturn' | 'deleteMany', jest.Mock>;
};

const app = createApp();
const auth = `Bearer ${signToken({ userId: 1, role: 'COORDINATOR', staffId: null })}`;
const url = '/api/staff/7/unavailability';

// Echoes the rows back with ids, like Prisma's createManyAndReturn.
function echoCreatedRows() {
  db.unavailability.createManyAndReturn.mockImplementation(({ data }) =>
    Promise.resolve(data.map((row: object, i: number) => ({ id: i + 1, ...row }))),
  );
}

function savedRows() {
  return db.unavailability.createManyAndReturn.mock.calls[0][0].data;
}

beforeEach(() => {
  jest.resetAllMocks();
  db.staff.findUnique.mockResolvedValue({ id: 7, user: { email: 't007@examduties.local' } });
  echoCreatedRows();
});

describe('POST /api/staff/:id/unavailability', () => {
  it('stores a whole day as 00:00 to 24:00', async () => {
    const res = await request(app)
      .post(url)
      .set('Authorization', auth)
      .send({ mode: 'WHOLE_DAY', date: '2027-01-11', note: 'On leave' });

    expect(res.status).toBe(201);
    expect(savedRows()).toEqual([
      { staffId: 7, date: '2027-01-11', startMin: 0, endMin: 1440, note: 'On leave' },
    ]);
    expect(res.body).toHaveLength(1);
  });

  it('stores a custom range as given', async () => {
    const res = await request(app)
      .post(url)
      .set('Authorization', auth)
      .send({ mode: 'RANGE', date: '2027-01-12', startMin: 570, endMin: 630 });

    expect(res.status).toBe(201);
    expect(savedRows()).toEqual([
      { staffId: 7, date: '2027-01-12', startMin: 570, endMin: 630, note: null },
    ]);
  });

  it('copies the date and times of each picked session', async () => {
    db.examSession.findMany.mockResolvedValue([
      { id: 1, date: '2027-01-11', startMin: 540, endMin: 660 },
      { id: 3, date: '2027-01-12', startMin: 540, endMin: 660 },
    ]);

    const res = await request(app)
      .post(url)
      .set('Authorization', auth)
      .send({ mode: 'SESSIONS', sessionIds: [3, 1] });

    expect(res.status).toBe(201);
    expect(savedRows()).toEqual([
      { staffId: 7, date: '2027-01-11', startMin: 540, endMin: 660, note: null },
      { staffId: 7, date: '2027-01-12', startMin: 540, endMin: 660, note: null },
    ]);
    expect(res.body).toHaveLength(2);
  });

  it('returns 400 naming session ids that do not exist, and saves nothing', async () => {
    db.examSession.findMany.mockResolvedValue([
      { id: 1, date: '2027-01-11', startMin: 540, endMin: 660 },
    ]);

    const res = await request(app)
      .post(url)
      .set('Authorization', auth)
      .send({ mode: 'SESSIONS', sessionIds: [1, 42] });

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({
      code: 'BAD_REQUEST',
      message: 'Session(s) not found: 42',
      details: { missingSessionIds: [42] },
    });
    expect(db.unavailability.createManyAndReturn).not.toHaveBeenCalled();
  });

  it.each([
    ['end before start', { mode: 'RANGE', date: '2027-01-12', startMin: 600, endMin: 540 }],
    ['end equal to start', { mode: 'RANGE', date: '2027-01-12', startMin: 600, endMin: 600 }],
    ['end after 24:00', { mode: 'RANGE', date: '2027-01-12', startMin: 600, endMin: 1441 }],
    ['negative start', { mode: 'RANGE', date: '2027-01-12', startMin: -10, endMin: 60 }],
    ['impossible date', { mode: 'WHOLE_DAY', date: '2027-02-30' }],
    ['wrong date format', { mode: 'WHOLE_DAY', date: '12/01/2027' }],
    ['no sessions picked', { mode: 'SESSIONS', sessionIds: [] }],
    ['the same session twice', { mode: 'SESSIONS', sessionIds: [1, 1] }],
    ['an unknown mode', { mode: 'WEEKLY', date: '2027-01-12' }],
    ['no mode', { date: '2027-01-12' }],
  ])('returns 400 for %s', async (_label, body) => {
    const res = await request(app).post(url).set('Authorization', auth).send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(db.unavailability.createManyAndReturn).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown staff member', async () => {
    db.staff.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post(url)
      .set('Authorization', auth)
      .send({ mode: 'WHOLE_DAY', date: '2027-01-11' });

    expect(res.status).toBe(404);
  });
});

describe('GET /api/staff/:id/unavailability', () => {
  it("lists the staff member's ranges in date order", async () => {
    db.unavailability.findMany.mockResolvedValue([{ id: 1, date: '2027-01-11' }]);

    const res = await request(app).get(url).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(db.unavailability.findMany).toHaveBeenCalledWith({
      where: { staffId: 7 },
      orderBy: [{ date: 'asc' }, { startMin: 'asc' }],
    });
  });

  it('returns 404 for an unknown staff member', async () => {
    db.staff.findUnique.mockResolvedValue(null);

    const res = await request(app).get(url).set('Authorization', auth);

    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/staff/:id/unavailability/:unavailabilityId', () => {
  it('deletes a range of this staff member', async () => {
    db.unavailability.deleteMany.mockResolvedValue({ count: 1 });

    const res = await request(app).delete(`${url}/5`).set('Authorization', auth);

    expect(res.status).toBe(204);
    expect(db.unavailability.deleteMany).toHaveBeenCalledWith({ where: { id: 5, staffId: 7 } });
  });

  it('returns 404 when the range is missing or belongs to someone else', async () => {
    db.unavailability.deleteMany.mockResolvedValue({ count: 0 });

    const res = await request(app).delete(`${url}/5`).set('Authorization', auth);

    expect(res.status).toBe(404);
  });
});
