// Staff side of cancellation (FR-14, BR-10): a request only for an own primary duty in the latest
// published version, one pending request per duty, and the "my requests" list.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import {
  coordinatorAuth,
  staffAuth,
  T1,
  T1_SEAT,
  T2,
  T3_STANDBY,
  V1,
  type FakeDb,
} from './cancellation-fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./cancellation-fixtures').fakePrisma());
jest.mock('../../../core/socket', () => ({ notifyStaff: jest.fn() }));

const db = prisma as unknown as FakeDb;
const app = createApp();

function ask(staffId: number, body: object) {
  return request(app)
    .post('/api/me/cancellations')
    .set('Authorization', staffAuth(staffId))
    .send(body);
}

function myRequests(staffId: number) {
  return request(app).get('/api/me/cancellations').set('Authorization', staffAuth(staffId));
}

beforeEach(() => {
  // Not resetAllMocks: that would remove the fake's implementations.
  jest.clearAllMocks();
  db.reset();
});

describe('POST /api/me/cancellations', () => {
  it('saves a PENDING request for an own primary duty and leaves the duty assigned (BR-10)', async () => {
    const res = await ask(T1, { assignmentId: T1_SEAT, reason: '  Family wedding  ' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: 'PENDING',
      reason: 'Family wedding',
      staff: { id: T1, code: 'T-001' },
      duty: { assignmentId: T1_SEAT, versionId: V1, room: 'Room 101', courseCode: 'SEN-311' },
      replacement: null,
    });
    const t = db.tables();
    expect(t.requests).toHaveLength(1);
    expect(t.assignments.find((a) => a.id === T1_SEAT)).toBeDefined();
    expect(t.changeLogs).toEqual([
      expect.objectContaining({
        actorId: 11,
        action: 'CANCELLATION_REQUESTED',
        versionId: V1,
        details: expect.objectContaining({
          assignmentId: T1_SEAT,
          staffId: T1,
          reason: 'Family wedding',
        }),
      }),
    ]);
  });

  it("gives 404 for another person's duty, the same as a missing one, and saves nothing", async () => {
    const other = await ask(T2, { assignmentId: T1_SEAT, reason: 'Not mine' });
    const missing = await ask(T2, { assignmentId: 9999, reason: 'Missing' });

    expect(other.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(other.body.error.message).toBe(missing.body.error.message);
    expect(db.tables().requests).toHaveLength(0);
  });

  it('refuses a standby row with 400', async () => {
    const res = await ask(3, { assignmentId: T3_STANDBY, reason: 'Busy' });

    expect(res.status).toBe(400);
    expect(db.tables().requests).toHaveLength(0);
  });

  it('gives 409 NOT_CURRENT for a duty that is not in the latest published version', async () => {
    // Version 2 is published with a copy of T-001's seat, so version 1's row is old.
    const t = db.tables();
    t.versions.push({ ...t.versions[0], id: 2, versionNo: 2, basedOnId: V1 });
    t.assignments.push({ ...t.assignments[0], id: 201, versionId: 2 });

    const old = await ask(T1, { assignmentId: T1_SEAT, reason: 'Old row' });
    const current = await ask(T1, { assignmentId: 201, reason: 'Current row' });

    expect(old.status).toBe(409);
    expect(old.body.error.code).toBe('NOT_CURRENT');
    expect(current.status).toBe(201);
  });

  it('gives 409 ALREADY_PENDING for a second request for the same duty', async () => {
    await ask(T1, { assignmentId: T1_SEAT, reason: 'First' });

    const res = await ask(T1, { assignmentId: T1_SEAT, reason: 'Second' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ALREADY_PENDING');
    expect(db.tables().requests).toHaveLength(1);
  });

  it('allows a new request once the earlier one was rejected', async () => {
    const first = await ask(T1, { assignmentId: T1_SEAT, reason: 'First' });
    await request(app)
      .post(`/api/cancellations/${first.body.id}/reject`)
      .set('Authorization', coordinatorAuth)
      .send({});

    const res = await ask(T1, { assignmentId: T1_SEAT, reason: 'Again' });

    expect(res.status).toBe(201);
  });

  it('gives 400 for a missing reason or assignment id', async () => {
    const noReason = await ask(T1, { assignmentId: T1_SEAT, reason: '   ' });
    const noId = await ask(T1, { reason: 'Why' });

    expect(noReason.status).toBe(400);
    expect(noReason.body.error.code).toBe('VALIDATION_ERROR');
    expect(noId.status).toBe(400);
  });
});

describe('GET /api/me/cancellations', () => {
  it("lists only the caller's requests, with the duty's id in the current roster and the reject note", async () => {
    const mine = await ask(T1, { assignmentId: T1_SEAT, reason: 'Mine' });
    await ask(T2, { assignmentId: 102, reason: 'Theirs' });
    await request(app)
      .post(`/api/cancellations/${mine.body.id}/reject`)
      .set('Authorization', coordinatorAuth)
      .send({ note: 'No cover available that day' });

    const res = await myRequests(T1);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      id: mine.body.id,
      status: 'REJECTED',
      currentAssignmentId: T1_SEAT,
      note: 'No cover available that day',
      decidedBy: 'coordinator@bahria.edu.pk',
    });
  });
});
