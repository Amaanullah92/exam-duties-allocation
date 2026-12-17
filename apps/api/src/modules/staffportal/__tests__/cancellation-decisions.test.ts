// Coordinator side of cancellation (FR-14, BR-09, V8): the list, suggestions with standby first,
// approve as a quick revision (replacement, standby activation, vacant), the V8 refusal, reject,
// and the 409s that save nothing.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import { notifyStaff } from '../../../core/socket';
import {
  coordinatorAuth,
  staffAuth,
  T1,
  T1_SEAT,
  T2,
  T3,
  T4,
  T5,
  V1,
  type FakeDb,
} from './cancellation-fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./cancellation-fixtures').fakePrisma());
jest.mock('../../../core/socket', () => ({ notifyStaff: jest.fn() }));

const db = prisma as unknown as FakeDb;
const app = createApp();

/** T-001 asks to be let off their seat in Room 101 (session 1). Returns the request id. */
async function t1Requests(): Promise<number> {
  const res = await request(app)
    .post('/api/me/cancellations')
    .set('Authorization', staffAuth(T1))
    .send({ assignmentId: T1_SEAT, reason: 'Medical appointment' });
  return res.body.id as number;
}

function approve(id: number, replacementStaffId: number | null) {
  return request(app)
    .post(`/api/cancellations/${id}/approve`)
    .set('Authorization', coordinatorAuth)
    .send({ replacementStaffId });
}

function reject(id: number, body: object = {}) {
  return request(app)
    .post(`/api/cancellations/${id}/reject`)
    .set('Authorization', coordinatorAuth)
    .send(body);
}

/** Rows of a version as `T-00x kind room` text, sorted, for easy comparison. */
function rowsOf(versionId: number): string[] {
  return db
    .tables()
    .assignments.filter((a) => a.versionId === versionId)
    .map((a) => `${a.staffId} ${a.kind} ${a.sessionRoomId ?? `s${a.sessionId}`} ${a.source}`)
    .sort();
}

/** Copies of the tables that change, to prove a refusal saved nothing. */
function savedState() {
  const t = db.tables();
  return structuredClone({
    versions: t.versions,
    assignments: t.assignments,
    requests: t.requests,
    notifications: t.notifications,
    changeLogs: t.changeLogs,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
});

describe('GET /api/cancellations', () => {
  it('lists requests newest first and filters by status', async () => {
    const first = await t1Requests();
    const second = (
      await request(app)
        .post('/api/me/cancellations')
        .set('Authorization', staffAuth(T4))
        .send({ assignmentId: 104, reason: 'Conference' })
    ).body.id;
    await reject(first, { note: 'Exam week' });

    const all = await request(app).get('/api/cancellations').set('Authorization', coordinatorAuth);
    const pending = await request(app)
      .get('/api/cancellations?status=PENDING')
      .set('Authorization', coordinatorAuth);
    const bad = await request(app)
      .get('/api/cancellations?status=MAYBE')
      .set('Authorization', coordinatorAuth);

    expect(all.body.map((r: { id: number }) => r.id)).toEqual([second, first]);
    expect(all.body[1]).toMatchObject({ status: 'REJECTED', note: 'Exam week' });
    expect(pending.body.map((r: { id: number }) => r.id)).toEqual([second]);
    expect(bad.status).toBe(400);
  });
});

describe('GET /api/cancellations/:id', () => {
  it('suggests the standby of that session first, then by workload, and lists the ineligible with reasons', async () => {
    const id = await t1Requests();

    const res = await request(app)
      .get(`/api/cancellations/${id}`)
      .set('Authorization', coordinatorAuth);

    expect(res.status).toBe(200);
    expect(res.body.request).toMatchObject({ id, status: 'PENDING' });
    expect(res.body.options.inCurrentRoster).toBe(true);
    // T-003 is standby in session 1; T-005 (standby elsewhere, 0 h) comes before T-004 (2 h).
    expect(
      res.body.options.suggestions.map((c: { staff: { code: string } }) => c.staff.code),
    ).toEqual(['T-003', 'T-005', 'T-004']);
    expect(res.body.options.suggestions[0].isStandby).toBe(true);
    // T-002 already sits in session 1; the requester is in neither list.
    expect(res.body.options.ineligible).toEqual([
      {
        staff: { id: T2, code: 'T-002', name: 'Teacher 2' },
        reasons: [expect.objectContaining({ code: 'OVERLAP' })],
      },
    ]);
  });

  it('gives 404 for an unknown request and 400 for a bad id', async () => {
    const missing = await request(app)
      .get('/api/cancellations/999')
      .set('Authorization', coordinatorAuth);
    const bad = await request(app)
      .get('/api/cancellations/abc')
      .set('Authorization', coordinatorAuth);

    expect(missing.status).toBe(404);
    expect(bad.status).toBe(400);
  });
});

describe('POST /api/cancellations/:id/approve', () => {
  it('publishes a new version with the replacement, marks the request approved and notifies both staff', async () => {
    const id = await t1Requests();

    const res = await approve(id, T4);

    expect(res.status).toBe(200);
    expect(res.body.request).toMatchObject({ status: 'APPROVED', replacement: { id: T4 } });
    expect(res.body.version).toMatchObject({ versionNo: 2, status: 'PUBLISHED', basedOnId: V1 });
    expect(res.body.standbyActivated).toBe(false);
    expect(res.body.changedStaffIds).toEqual([T1, T4]);

    const v2 = res.body.version.id;
    expect(rowsOf(v2)).toEqual([
      '2 PRIMARY 11 AUTO',
      '3 STANDBY s1 AUTO',
      '4 PRIMARY 10 CANCELLATION_REPLACEMENT',
      '4 PRIMARY 20 AUTO',
      '5 STANDBY s2 AUTO',
    ]);
    // Version 1 is never changed (BR-11).
    expect(rowsOf(V1)).toContain('1 PRIMARY 10 AUTO');
    expect(db.tables().versions.find((v) => v.id === v2)?.snapshot).toBeTruthy();

    const t = db.tables();
    expect(t.notifications.map((n) => [n.staffId, n.versionId])).toEqual([
      [T1, v2],
      [T4, v2],
    ]);
    expect(t.changeLogs.map((c) => c.action)).toEqual([
      'CANCELLATION_REQUESTED',
      'DRAFT_CREATED',
      'CANCELLATION_APPROVED',
      'VERSION_PUBLISHED',
    ]);
    expect(notifyStaff).toHaveBeenCalledWith([T1], expect.objectContaining({ versionNo: 2 }));
    expect(notifyStaff).toHaveBeenCalledWith([T4], {
      versionNo: 2,
      message: 'Roster version 2 is published. You have been given a new duty.',
    });
  });

  it('activates the standby of that session: deletes the standby row and adds a STANDBY_ACTIVATION seat', async () => {
    const id = await t1Requests();

    const res = await approve(id, T3);

    expect(res.status).toBe(200);
    expect(res.body.standbyActivated).toBe(true);
    expect(rowsOf(res.body.version.id)).toEqual([
      '2 PRIMARY 11 AUTO',
      '3 PRIMARY 10 STANDBY_ACTIVATION',
      '4 PRIMARY 20 AUTO',
      '5 STANDBY s2 AUTO',
    ]);
    const actions = db.tables().changeLogs.map((c) => c.action);
    expect(actions).toContain('STANDBY_ACTIVATED');
    expect(notifyStaff).toHaveBeenCalledWith([T3], expect.objectContaining({ versionNo: 2 }));
  });

  it('V8: refuses a standby who is over the limit with the reasons and other candidates, and saves nothing', async () => {
    const id = await t1Requests();
    // T-003 may have no primary duties at all, so activating them breaks BR-03.
    db.tables().staff.find((s) => s.id === T3)!.maxDuties = 0;
    const before = savedState();

    const res = await approve(id, T3);

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'RULE_VIOLATION',
      message: 'T-003 cannot take this duty',
    });
    expect(res.body.error.details.reasons).toEqual([
      expect.objectContaining({ code: 'MAX_TOTAL' }),
    ]);
    expect(
      res.body.error.details.suggestions.map((c: { staff: { id: number } }) => c.staff.id),
    ).toEqual([T5, T4]);
    expect(savedState()).toEqual(before);
    expect(notifyStaff).not.toHaveBeenCalled();
  });

  it('leaves the seat vacant when the replacement is null; only the requester is affected', async () => {
    const id = await t1Requests();

    const res = await approve(id, null);

    expect(res.status).toBe(200);
    expect(res.body.changedStaffIds).toEqual([T1]);
    expect(res.body.warning).toEqual({ openSeats: 1, openStandby: 0 });
    expect(rowsOf(res.body.version.id)).not.toContain('1 PRIMARY 10 AUTO');
    expect(notifyStaff).toHaveBeenCalledWith([T1], expect.anything());
    expect(notifyStaff).toHaveBeenCalledWith([], expect.anything());
    expect(
      db.tables().changeLogs.find((c) => c.action === 'CANCELLATION_APPROVED')?.details,
    ).toMatchObject({
      leftVacant: true,
      replacementStaffId: null,
    });
  });

  it('refuses with 409 DRAFT_HAS_CONFLICTS when another copied row breaks a rule now, and saves nothing', async () => {
    const id = await t1Requests();
    // After v1 was published, T-002 became unavailable for session 1, where they hold Room 102.
    db.tables().staff.find((s) => s.id === T2)!.unavailability = [
      { id: 1, staffId: T2, date: '2027-01-11', startMin: 540, endMin: 660 },
    ];
    const before = savedState();

    const res = await approve(id, T4);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DRAFT_HAS_CONFLICTS');
    expect(res.body.error.details.conflicts).toEqual([
      expect.objectContaining({
        assignment: expect.objectContaining({ staff: expect.objectContaining({ code: 'T-002' }) }),
        reasons: [expect.objectContaining({ code: 'UNAVAILABLE' })],
      }),
    ]);
    // The new version, the moved seat, the decision and the logs are all rolled back.
    expect(savedState()).toEqual(before);
    expect(db.tables().requests[0].status).toBe('PENDING');
    expect(notifyStaff).not.toHaveBeenCalled();
  });

  it('refuses with 409 DRAFT_OPEN while a draft is open, and saves nothing', async () => {
    const id = await t1Requests();
    db.tables().versions.push({
      id: 2,
      versionNo: 2,
      status: 'DRAFT',
      basedOnId: V1,
      createdById: 1,
      createdAt: new Date(),
    });
    const before = savedState();

    const res = await approve(id, T4);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DRAFT_OPEN');
    expect(res.body.error.message).toMatch(/draft roster is open/);
    expect(savedState()).toEqual(before);
  });

  it('refuses a request that is already decided, and the requester as their own replacement', async () => {
    const id = await t1Requests();

    const self = await approve(id, T1);
    await approve(id, T4);
    const again = await approve(id, T5);

    expect(self.status).toBe(400);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_DECIDED');
  });

  it('requires replacementStaffId to be given, as a staff id or null', async () => {
    const id = await t1Requests();

    const res = await request(app)
      .post(`/api/cancellations/${id}/approve`)
      .set('Authorization', coordinatorAuth)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/cancellations/:id/reject', () => {
  it('marks the request rejected, keeps the roster, stores a notification without a version and tells the staff member', async () => {
    const id = await t1Requests();
    const versionsBefore = db.tables().versions.length;

    const res = await reject(id, { note: 'No cover available' });

    expect(res.status).toBe(200);
    expect(res.body.request).toMatchObject({ status: 'REJECTED', note: 'No cover available' });
    const t = db.tables();
    expect(t.versions).toHaveLength(versionsBefore);
    expect(t.notifications).toEqual([
      expect.objectContaining({
        staffId: T1,
        versionId: null,
        message:
          'Your cancellation request for SEN-311 in Room 101, 2027-01-11 09:00-11:00 was rejected. ' +
          'The duty stays yours. Note: No cover available',
      }),
    ]);
    expect(t.changeLogs.at(-1)).toMatchObject({
      action: 'CANCELLATION_REJECTED',
      versionId: null,
      details: { requestId: id, note: 'No cover available' },
    });
    expect(notifyStaff).toHaveBeenCalledWith([T1], {
      versionNo: 1,
      message: t.notifications[0].message,
    });
  });

  it('gives 409 for a request that is already decided', async () => {
    const id = await t1Requests();
    await reject(id);

    const res = await reject(id);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ALREADY_DECIDED');
  });
});
