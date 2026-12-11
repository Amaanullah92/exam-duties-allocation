// Reading the draft (workload and stale-row conflicts), vacancies with candidates or reasons,
// and the candidates list for one slot. The real engine runs; the database is mocked.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import { listVacancies } from '../vacancies.service';
import {
  baseRows,
  busy,
  coordinatorAuth,
  DAY1,
  PUBLISHED_ID,
  primary,
  staff,
  useWorld,
  type MockDb,
} from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();

const get = (path: string) =>
  request(app).get(`/api/rosters/draft${path}`).set('Authorization', coordinatorAuth);

const staffIds = (list: { staff: { id: number } }[]) => list.map((c) => c.staff.id);

beforeEach(() => {
  jest.resetAllMocks();
});

describe('GET /api/rosters/draft', () => {
  it('returns null when there is no draft', async () => {
    useWorld(db, { draft: null });

    const res = await get('');

    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
  });

  it('returns the version, described assignments and every active staff member’s workload (V6)', async () => {
    useWorld(db);

    const res = await get('');

    expect(res.status).toBe(200);
    expect(res.body.version).toMatchObject({ id: 5, versionNo: 2, status: 'DRAFT' });
    expect(res.body.assignments[0]).toEqual({
      id: 101,
      kind: 'PRIMARY',
      source: 'AUTO',
      staff: { id: 1, code: 'T-001', name: 'Teacher 1' },
      session: { id: 1, date: DAY1, startMin: 540, endMin: 720 },
      sessionRoom: {
        id: 10,
        room: { id: 1, name: 'Room 1' },
        courseCode: 'CS-10',
        courseTitle: 'Course 10',
      },
    });
    expect(res.body.assignments[2]).toMatchObject({ kind: 'STANDBY', sessionRoom: null });
    expect(
      res.body.workload.map((w: { code: string; duties: number; hours: number }) => [
        w.code,
        w.duties,
        w.hours,
      ]),
    ).toEqual([
      ['T-001', 1, 3],
      ['T-002', 1, 3],
      ['T-003', 0, 0], // standby does not count (BR-09)
      ['T-004', 1, 2],
      ['T-005', 0, 0],
    ]);
    expect(res.body.conflicts).toEqual([]);
  });

  it('flags a row whose staff member became unavailable after it was made', async () => {
    useWorld(db, {
      staff: [
        staff(1, { unavailability: [busy(1, DAY1, 600, 660)] }),
        staff(2),
        staff(3),
        staff(4),
      ],
    });

    const res = await get('');

    expect(res.body.conflicts).toHaveLength(1);
    expect(res.body.conflicts[0].assignment).toMatchObject({ id: 101, staff: { id: 1 } });
    expect(res.body.conflicts[0].reasons.map((r: { code: string }) => r.code)).toEqual([
      'UNAVAILABLE',
    ]);
  });

  it('flags a row whose staff member was deactivated, and still shows their workload', async () => {
    useWorld(db, { staff: [staff(1), staff(2), staff(3), staff(4, { active: false })] });

    const res = await get('');

    expect(res.body.conflicts).toHaveLength(1);
    expect(res.body.conflicts[0].assignment).toMatchObject({ id: 104, staff: { id: 4 } });
    expect(res.body.conflicts[0].reasons.map((r: { code: string }) => r.code)).toEqual([
      'INACTIVE',
    ]);
    expect(res.body.workload).toContainEqual(
      expect.objectContaining({ id: 4, active: false, duties: 1 }),
    );
  });

  it('flags the rows over a lowered limit', async () => {
    // T-001 holds two duties, but maxDuties was lowered to 1 afterwards.
    useWorld(db, {
      rows: [primary(101, 1, 1, 10), primary(106, 1, 3, 30)],
      staff: [staff(1, { maxDuties: 1 })],
    });

    const res = await get('');

    expect(res.body.conflicts.map((c: { assignment: { id: number } }) => c.assignment.id)).toEqual([
      101, 106,
    ]);
    expect(res.body.conflicts[0].reasons[0].code).toBe('MAX_TOTAL');
  });
});

describe('GET /api/rosters/draft/vacancies', () => {
  it('lists open seats with candidates, standby of the session first', async () => {
    useWorld(db);

    const res = await get('/vacancies');

    expect(res.status).toBe(200);
    expect(res.body.seats).toHaveLength(2);
    const [lab, r20] = res.body.seats;
    expect(lab).toMatchObject({
      sessionRoom: { id: 11, room: { name: 'Lab 1' } },
      required: 2,
      filled: 1,
      openSeatNos: [2],
    });
    expect(staffIds(lab.candidates)).toEqual([3, 5, 4]);
    expect(lab.candidates[0]).toMatchObject({ isStandby: true, staff: { code: 'T-003' } });
    expect(lab.reasonsByStaff).toBeUndefined();
    expect(staffIds(r20.candidates)).toEqual([5, 4]);
    expect(res.body.standby).toEqual([]);
  });

  it('gives reasons per staff member and counts when nobody can take a slot (FR-08)', async () => {
    useWorld(db, { staff: [staff(1), staff(2)], rows: baseRows.slice(0, 2) });

    const res = await get('/vacancies');

    const lab = res.body.seats.find(
      (s: { sessionRoom: { id: number } }) => s.sessionRoom.id === 11,
    );
    expect(lab.candidates).toEqual([]);
    expect(lab.reasonCounts).toMatchObject({ OVERLAP: 2, UNAVAILABLE: 0 });
    expect(staffIds(lab.reasonsByStaff)).toEqual([1, 2]);
    expect(res.body.standby).toHaveLength(1);
    expect(res.body.standby[0]).toMatchObject({
      session: { id: 1 },
      openPositionNos: [1],
      candidates: [],
      reasonCounts: { OVERLAP: 2 },
    });
  });

  it('returns 409 NO_DRAFT when there is no draft', async () => {
    useWorld(db, { draft: null });

    const res = await get('/vacancies');

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_DRAFT');
  });

  it('works for any version id, so published roster views can reuse it', async () => {
    useWorld(db);

    const result = await listVacancies(PUBLISHED_ID);

    expect(result.versionId).toBe(PUBLISHED_ID);
    expect(db.assignment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { versionId: PUBLISHED_ID } }),
    );
  });
});

describe('GET /api/rosters/draft/candidates', () => {
  it('lists eligible staff in suggestion order and the rest with reasons', async () => {
    useWorld(db);

    const res = await get('/candidates?kind=PRIMARY&sessionRoomId=20');

    expect(res.status).toBe(200);
    expect(res.body.target).toEqual({ sessionId: 2, sessionRoomId: 20, kind: 'PRIMARY' });
    expect(staffIds(res.body.eligible)).toEqual([5, 4]);
    expect(staffIds(res.body.ineligible)).toEqual([1, 2, 3]);
    expect(res.body.ineligible[0].reasons[0]).toMatchObject({ code: 'OVERLAP' });
  });

  it('leaves out the replaced row and its person when replacing', async () => {
    useWorld(db);

    const res = await get('/candidates?kind=PRIMARY&sessionRoomId=11&replacingAssignmentId=102');

    expect(res.status).toBe(200);
    expect(staffIds(res.body.eligible)).toEqual([3, 5, 4]);
    expect(staffIds(res.body.ineligible)).toEqual([1]);
  });

  it('lists standby candidates for a session', async () => {
    useWorld(db);

    const res = await get('/candidates?kind=STANDBY&sessionId=3');

    expect(res.status).toBe(200);
    // T-004 invigilates S3, so cannot also be standby there.
    expect(staffIds(res.body.ineligible)).toEqual([4]);
  });

  it.each([
    [
      'a replaced row from another slot',
      '?kind=PRIMARY&sessionRoomId=11&replacingAssignmentId=104',
    ],
    ['an unknown session room', '?kind=PRIMARY&sessionRoomId=99'],
  ])('returns 400 BAD_REQUEST for %s', async (_label, query) => {
    useWorld(db);

    const res = await get(`/candidates${query}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it.each([
    ['no kind', ''],
    ['text id', '?kind=PRIMARY&sessionRoomId=abc'],
    ['STANDBY without session', '?kind=STANDBY'],
  ])('returns 400 VALIDATION_ERROR for %s', async (_label, query) => {
    useWorld(db);

    const res = await get(`/candidates${query}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
