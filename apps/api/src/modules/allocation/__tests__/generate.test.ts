// POST /api/rosters/draft/generate: first draft, fill and reset modes, vacancies (V4),
// the published-roster guard and validation. The real engine runs; the database is mocked.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import {
  coordinatorAuth,
  createdRows,
  DRAFT_ID,
  loggedActions,
  nothingWritten,
  primary,
  published,
  staff,
  useWorld,
  type MockDb,
} from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();

function generate(body: unknown) {
  return request(app)
    .post('/api/rosters/draft/generate')
    .set('Authorization', coordinatorAuth)
    .send(body as object);
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe('POST /api/rosters/draft/generate', () => {
  it('creates version 1 and fills every seat and standby position on the first run (V1)', async () => {
    useWorld(db, { draft: null, rows: [] });

    const res = await generate({ mode: 'fill' });

    expect(res.status).toBe(200);
    expect(db.rosterVersion.create).toHaveBeenCalledWith({
      data: { versionNo: 1, status: 'DRAFT', createdById: 1 },
    });
    expect(res.body.counts).toEqual({ created: 6, kept: 0, removed: 0 });
    expect(res.body.vacancies).toEqual([]);
    expect(res.body.standbyShortfalls).toEqual([]);
    expect(createdRows(db).every((r) => r.source === 'AUTO' && r.versionId === DRAFT_ID)).toBe(
      true,
    );
    expect(loggedActions(db)).toEqual(['DRAFT_CREATED', 'ALLOCATION_GENERATED']);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it('never gives one person both overlapping sessions (V2)', async () => {
    useWorld(db, { draft: null, rows: [] });

    await generate({ mode: 'fill' });

    const rows = createdRows(db);
    const inS1 = new Set(rows.filter((r) => r.sessionId === 1).map((r) => r.staffId));
    const inS2 = rows.filter((r) => r.sessionId === 2).map((r) => r.staffId);
    expect(inS2.length).toBe(1);
    expect(inS2.some((id) => inS1.has(id))).toBe(false);
  });

  it('fill keeps existing rows and inserts only new ones', async () => {
    useWorld(db, { rows: [primary(101, 1, 1, 10)] });

    const res = await generate({ mode: 'fill' });

    expect(res.status).toBe(200);
    expect(db.assignment.deleteMany).not.toHaveBeenCalled();
    expect(db.rosterVersion.create).not.toHaveBeenCalled();
    expect(res.body.counts).toEqual({ created: 5, kept: 1, removed: 0 });
    expect(createdRows(db).some((r) => r.sessionRoomId === 10)).toBe(false);
    expect(loggedActions(db)).toEqual(['ALLOCATION_GENERATED']);
  });

  it('reset deletes the draft rows first, then allocates from scratch', async () => {
    useWorld(db, { rows: [] });
    db.assignment.deleteMany.mockResolvedValue({ count: 4 });

    const res = await generate({ mode: 'reset' });

    expect(res.status).toBe(200);
    expect(db.assignment.deleteMany).toHaveBeenCalledWith({ where: { versionId: DRAFT_ID } });
    const deletedAt = db.assignment.deleteMany.mock.invocationCallOrder[0];
    const loadedAt = db.assignment.findMany.mock.invocationCallOrder[0];
    expect(deletedAt).toBeLessThan(loadedAt);
    expect(res.body.counts).toEqual({ created: 6, kept: 0, removed: 4 });
    expect(db.changeLog.create.mock.calls[0][0].data.details).toMatchObject({
      mode: 'reset',
      removed: 4,
    });
  });

  it('lists vacancies with names and reason counts when staff run short (V4)', async () => {
    useWorld(db, { rows: [], staff: [staff(1), staff(2)] });

    const res = await generate({ mode: 'fill' });

    expect(res.status).toBe(200);
    // Two people cover R10 and one lab seat in S1; the second lab seat and S2 overlap them.
    const lab = res.body.vacancies.find(
      (v: { sessionRoom: { id: number } }) => v.sessionRoom.id === 11,
    );
    expect(lab).toMatchObject({
      seatNo: 2,
      sessionRoom: { room: { name: 'Lab 1' }, courseCode: 'CS-11' },
      session: { date: '2027-01-12', startMin: 540, endMin: 720 },
      reasonCounts: { OVERLAP: 2, UNAVAILABLE: 0, INACTIVE: 0, MAX_TOTAL: 0, MAX_PER_DAY: 0 },
    });
    expect(lab.reasonsByStaff[0].staff).toEqual({ id: 1, code: 'T-001', name: 'Teacher 1' });
    expect(res.body.standbyShortfalls).toHaveLength(1);
    expect(db.changeLog.create.mock.calls[0][0].data.details).toMatchObject({
      vacancies: res.body.vacancies.length,
      standbyShortfalls: 1,
    });
  });

  it('refuses with 409 REVISE_FIRST when a version is published and there is no draft', async () => {
    useWorld(db, { draft: null, published });

    const res = await generate({ mode: 'fill' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('REVISE_FIRST');
    expect(nothingWritten(db)).toBe(true);
  });

  it('turns a race on the one-draft index into 409', async () => {
    useWorld(db, { draft: null, rows: [] });
    db.rosterVersion.create.mockRejectedValue({ code: 'P2002' });

    const res = await generate({ mode: 'fill' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it.each([[{ mode: 'everything' }], [{}], [{ mode: 1 }]])(
    'rejects body %j with 400',
    async (body) => {
      useWorld(db);

      const res = await generate(body);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(db.$transaction).not.toHaveBeenCalled();
    },
  );
});
