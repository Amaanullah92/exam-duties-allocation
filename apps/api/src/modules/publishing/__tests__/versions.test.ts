// GET /api/rosters, /api/rosters/:id, /:id/view and /:id/vacancies: the versions list, published
// versions read from the snapshot, drafts read live, and 404 for unknown ids.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import {
  coordinatorAuth,
  draftV2,
  fullRoster,
  publishedV1,
  useWorld,
  V1_ID,
  V2_ID,
  type MockDb,
} from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();

function get(path: string) {
  return request(app).get(path).set('Authorization', coordinatorAuth);
}

const frozenAssignment = {
  id: 1,
  kind: 'PRIMARY',
  source: 'AUTO',
  staff: { id: 1, code: 'T-001', name: 'Old Name' },
  session: { id: 1, date: '2027-01-12', startMin: 540, endMin: 720 },
  sessionRoom: { id: 10, room: { id: 1, name: 'Old Room' }, courseCode: 'CS-10', courseTitle: 'X' },
};
const frozenCounts = { assignments: 1, primary: 1, standby: 0, openSeats: 2, openStandby: 1 };
const v1WithSnapshot = {
  ...publishedV1,
  snapshot: { versionNo: 1, counts: frozenCounts, assignments: [frozenAssignment] },
};

beforeEach(() => {
  jest.resetAllMocks();
});

describe('GET /api/rosters', () => {
  it('lists versions newest first with publisher, assignment and vacancy counts', async () => {
    // T-005's row is missing from the draft, so it has one open seat.
    const draftRows = fullRoster(V2_ID).filter((r) => r.staffId !== 5);
    useWorld(db, { versions: [v1WithSnapshot, draftV2], rows: draftRows });
    db.rosterVersion.findMany.mockResolvedValue([
      { ...draftV2, publishedBy: null, _count: { assignments: 5 } },
      {
        ...v1WithSnapshot,
        publishedBy: { id: 1, email: 'coordinator@examduties.local', staff: null },
        _count: { assignments: 6 },
      },
    ]);

    const res = await get('/api/rosters');

    expect(res.status).toBe(200);
    expect(db.rosterVersion.findMany.mock.calls[0][0].orderBy).toEqual({ versionNo: 'desc' });
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toMatchObject({
      id: V2_ID,
      versionNo: 2,
      status: 'DRAFT',
      basedOnId: V1_ID,
      publishedBy: null,
      assignmentCount: 5,
      vacancyCount: 1,
    });
    expect(res.body[1]).toMatchObject({
      id: V1_ID,
      status: 'PUBLISHED',
      publishedBy: { id: 1, name: 'coordinator@examduties.local' },
      assignmentCount: 6,
      // From the snapshot: 2 open seats + 1 open standby position.
      vacancyCount: 3,
    });
  });
});

describe('GET /api/rosters/:id', () => {
  it('reads a published version from its snapshot, not from the live tables', async () => {
    useWorld(db, { versions: [v1WithSnapshot], rows: fullRoster(V1_ID) });

    const res = await get(`/api/rosters/${V1_ID}`);

    expect(res.status).toBe(200);
    expect(res.body.assignments).toEqual([frozenAssignment]);
    expect(res.body.counts).toEqual(frozenCounts);
    expect(res.body.version).toMatchObject({ id: V1_ID, status: 'PUBLISHED' });
    expect(db.assignment.findMany).not.toHaveBeenCalled();
  });

  it('builds a draft live from its assignments', async () => {
    useWorld(db, { versions: [publishedV1, draftV2], rows: fullRoster(V2_ID) });

    const res = await get(`/api/rosters/${V2_ID}`);

    expect(res.status).toBe(200);
    expect(res.body.counts).toBeNull();
    expect(res.body.assignments).toHaveLength(6);
    expect(res.body.assignments[0].staff).toEqual({ id: 1, code: 'T-001', name: 'Teacher 1' });
  });

  it('returns 404 for an unknown version', async () => {
    useWorld(db, { versions: [], rows: [] });

    const res = await get('/api/rosters/77');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 400 for an id that is not a number', async () => {
    const res = await get('/api/rosters/abc');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/rosters/:id/vacancies', () => {
  it("returns the version's open seats from the allocation module", async () => {
    const rows = fullRoster(V1_ID).filter((r) => r.staffId !== 5);
    useWorld(db, { versions: [publishedV1], rows });

    const res = await get(`/api/rosters/${V1_ID}/vacancies`);

    expect(res.status).toBe(200);
    expect(res.body.versionId).toBe(V1_ID);
    expect(res.body.seats).toHaveLength(1);
    expect(res.body.seats[0].sessionRoom.id).toBe(20);
    expect(res.body.standby).toEqual([]);
  });

  it('returns 404 for an unknown version', async () => {
    useWorld(db, { versions: [], rows: [] });

    const res = await get('/api/rosters/77/vacancies');

    expect(res.status).toBe(404);
  });
});

describe('GET /api/rosters/:id/view', () => {
  it('groups a published version from its snapshot, by staff when no view is given', async () => {
    useWorld(db, { versions: [v1WithSnapshot], rows: fullRoster(V1_ID) });

    const res = await get(`/api/rosters/${V1_ID}/view`);

    expect(res.status).toBe(200);
    expect(res.body.by).toBe('staff');
    expect(res.body.counts).toEqual(frozenCounts);
    // The frozen names prove the snapshot was used, not the live tables.
    expect(res.body.groups).toEqual([
      expect.objectContaining({
        staff: { id: 1, code: 'T-001', name: 'Old Name' },
        dutyCount: 1,
        hours: 3,
        standbyCount: 0,
      }),
    ]);
    expect(db.assignment.findMany).not.toHaveBeenCalled();
  });

  it.each(['date', 'room'])('returns the %s view', async (by) => {
    useWorld(db, { versions: [v1WithSnapshot], rows: [] });

    const res = await get(`/api/rosters/${V1_ID}/view?by=${by}`);

    expect(res.status).toBe(200);
    expect(res.body.by).toBe(by);
    expect(res.body.groups).toHaveLength(1);
  });

  it('groups a draft live from its assignments', async () => {
    useWorld(db, { versions: [publishedV1, draftV2], rows: fullRoster(V2_ID) });

    const res = await get(`/api/rosters/${V2_ID}/view?by=staff`);

    expect(res.status).toBe(200);
    // T-001 has two 3 h / 2 h seats; T-004 is only on standby, which does not count.
    expect(res.body.groups[0]).toMatchObject({ staff: { code: 'T-001' }, dutyCount: 2 });
    expect(res.body.groups[3]).toMatchObject({
      staff: { code: 'T-004' },
      dutyCount: 0,
      hours: 0,
      standbyCount: 1,
    });
  });

  it('returns 400 for an unknown view', async () => {
    const res = await get(`/api/rosters/${V1_ID}/view?by=course`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message + JSON.stringify(res.body.error.details)).toContain(
      'View must be staff, date or room',
    );
  });

  it('returns 404 for an unknown version', async () => {
    useWorld(db, { versions: [], rows: [] });

    const res = await get('/api/rosters/77/view?by=date');

    expect(res.status).toBe(404);
  });
});
