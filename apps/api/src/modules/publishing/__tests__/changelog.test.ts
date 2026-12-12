// GET /api/changelog: filters (action, version, date range), pagination, newest-first order,
// the actor's name, and validation of the query.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import { coordinatorAuth, type MockDb } from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();

function changelog(query = '') {
  return request(app).get(`/api/changelog${query}`).set('Authorization', coordinatorAuth);
}

/** The arguments passed to changeLog.findMany. */
function findArgs() {
  return db.changeLog.findMany.mock.calls[0][0];
}

const rows = [
  {
    id: 12,
    at: new Date('2026-12-12T10:00:00Z'),
    action: 'VERSION_PUBLISHED',
    versionId: 5,
    details: { versionNo: 2 },
    actor: { id: 1, email: 'coordinator@examduties.local', staff: null },
    version: { versionNo: 2 },
  },
  {
    id: 11,
    at: new Date('2026-12-12T09:00:00Z'),
    action: 'CANCELLATION_REQUESTED',
    versionId: null,
    details: {},
    actor: { id: 7, email: 't1@examduties.local', staff: { name: 'Teacher 1' } },
    version: null,
  },
];

beforeEach(() => {
  jest.resetAllMocks();
  db.changeLog.findMany.mockResolvedValue(rows);
  db.changeLog.count.mockResolvedValue(42);
});

describe('GET /api/changelog', () => {
  it('returns the first page newest first with actor names and the total', async () => {
    const res = await changelog();

    expect(res.status).toBe(200);
    expect(findArgs()).toMatchObject({
      where: {},
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      skip: 0,
      take: 20,
    });
    expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 42 });
    expect(res.body.items[0]).toMatchObject({
      id: 12,
      action: 'VERSION_PUBLISHED',
      versionNo: 2,
      actor: { id: 1, name: 'coordinator@examduties.local' },
    });
    expect(res.body.items[1]).toMatchObject({
      versionNo: null,
      actor: { id: 7, name: 'Teacher 1' },
    });
  });

  it('filters by action and version and passes the same filter to the count', async () => {
    await changelog('?action=VERSION_PUBLISHED&versionId=5');

    const where = { action: 'VERSION_PUBLISHED', versionId: 5 };
    expect(findArgs().where).toEqual(where);
    expect(db.changeLog.count).toHaveBeenCalledWith({ where });
  });

  it('covers whole days in a date range, up to the midnight after the end date', async () => {
    await changelog('?from=2026-12-01&to=2026-12-31');

    expect(findArgs().where.at).toEqual({
      gte: new Date(2026, 11, 1),
      lt: new Date(2027, 0, 1),
    });
  });

  it('accepts a range with only a start date', async () => {
    await changelog('?from=2026-12-12');

    expect(findArgs().where.at).toEqual({ gte: new Date(2026, 11, 12) });
  });

  it('skips earlier pages', async () => {
    const res = await changelog('?page=3&pageSize=10');

    expect(findArgs()).toMatchObject({ skip: 20, take: 10 });
    expect(res.body).toMatchObject({ page: 3, pageSize: 10 });
  });

  it.each([
    ['an unknown action', '?action=NOT_A_THING'],
    ['an end date before the start date', '?from=2026-12-12&to=2026-12-01'],
    ['an impossible date', '?from=2026-02-30'],
    ['a page size over 100', '?pageSize=500'],
    ['page 0', '?page=0'],
  ])('returns 400 for %s', async (_label, query) => {
    const res = await changelog(query);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(db.changeLog.findMany).not.toHaveBeenCalled();
  });
});
