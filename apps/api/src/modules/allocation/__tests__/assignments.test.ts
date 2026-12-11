// Manual draft changes: add, replace (V7 conflict), remove, full room, published version (V10),
// the standby-to-seat move and validation. The real engine runs; the database is mocked.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import {
  baseRows,
  coordinatorAuth,
  DRAFT_ID,
  loggedActions,
  nothingWritten,
  primary,
  PUBLISHED_ID,
  staff,
  useWorld,
  type MockDb,
} from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();

// T-005 holds R20 in S2 (11:30-13:30), which overlaps S1 (09:00-12:00).
const rows = [...baseRows, primary(105, 5, 2, 20)];

const add = (body: unknown) =>
  request(app)
    .post('/api/rosters/draft/assignments')
    .set('Authorization', coordinatorAuth)
    .send(body as object);

const replace = (id: number | string, body: unknown) =>
  request(app)
    .patch(`/api/rosters/draft/assignments/${id}`)
    .set('Authorization', coordinatorAuth)
    .send(body as object);

const remove = (id: number | string) =>
  request(app).delete(`/api/rosters/draft/assignments/${id}`).set('Authorization', coordinatorAuth);

beforeEach(() => {
  jest.resetAllMocks();
});

describe('POST /api/rosters/draft/assignments', () => {
  it('adds an eligible person with source MANUAL and logs it', async () => {
    useWorld(db);

    const res = await add({ kind: 'PRIMARY', sessionRoomId: 20, staffId: 4 });

    expect(res.status).toBe(201);
    expect(db.assignment.create).toHaveBeenCalledWith({
      data: {
        versionId: DRAFT_ID,
        staffId: 4,
        sessionId: 2,
        sessionRoomId: 20,
        kind: 'PRIMARY',
        source: 'MANUAL',
      },
    });
    expect(res.body).toMatchObject({
      kind: 'PRIMARY',
      source: 'MANUAL',
      staff: { id: 4, code: 'T-004', name: 'Teacher 4' },
      session: { id: 2, date: '2027-01-12' },
      sessionRoom: { id: 20, room: { name: 'Room 3' } },
    });
    expect(loggedActions(db)).toEqual(['ASSIGNMENT_ADDED']);
  });

  it('adds a standby position', async () => {
    useWorld(db, { rows: baseRows.filter((r) => r.id !== 103) });

    const res = await add({ kind: 'STANDBY', sessionId: 1, staffId: 5 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ kind: 'STANDBY', sessionRoom: null });
  });

  it('refuses a rule violation with 409 RULE_VIOLATION and saves nothing', async () => {
    // R20 is open, but T-001 already invigilates the overlapping S1.
    useWorld(db);

    const res = await add({ kind: 'PRIMARY', sessionRoomId: 20, staffId: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RULE_VIOLATION');
    expect(res.body.error.details.reasons.map((r: { code: string }) => r.code)).toEqual([
      'OVERLAP',
    ]);
    expect(nothingWritten(db)).toBe(true);
  });

  it('refuses a room that already has its invigilators with 409 ROOM_FULL', async () => {
    useWorld(db);

    const res = await add({ kind: 'PRIMARY', sessionRoomId: 10, staffId: 5 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ROOM_FULL');
    expect(res.body.error.message).toContain('Room 1');
    expect(nothingWritten(db)).toBe(true);
  });

  it('refuses a full standby pool with 409 STANDBY_FULL', async () => {
    useWorld(db);

    const res = await add({ kind: 'STANDBY', sessionId: 1, staffId: 5 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STANDBY_FULL');
  });

  it('moves the session standby into a seat: deletes the standby row, then adds the seat', async () => {
    useWorld(db);

    const res = await add({ kind: 'PRIMARY', sessionRoomId: 11, staffId: 3 });

    expect(res.status).toBe(201);
    expect(db.assignment.delete).toHaveBeenCalledWith({ where: { id: 103 } });
    const deletedAt = db.assignment.delete.mock.invocationCallOrder[0];
    expect(deletedAt).toBeLessThan(db.assignment.create.mock.invocationCallOrder[0]);
    expect(db.changeLog.create.mock.calls[0][0].data.details).toMatchObject({
      movedFromStandby: true,
    });
  });

  it('returns 409 NO_DRAFT when there is no draft', async () => {
    useWorld(db, { draft: null });

    const res = await add({ kind: 'PRIMARY', sessionRoomId: 20, staffId: 4 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_DRAFT');
  });

  it.each([
    ['unknown staff', { kind: 'PRIMARY', sessionRoomId: 20, staffId: 99 }],
    ['unknown session room', { kind: 'PRIMARY', sessionRoomId: 99, staffId: 4 }],
    ['unknown session', { kind: 'STANDBY', sessionId: 99, staffId: 4 }],
  ])('returns 400 BAD_REQUEST for %s', async (_label, body) => {
    useWorld(db);

    const res = await add(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
    expect(nothingWritten(db)).toBe(true);
  });

  it.each([
    ['PRIMARY without sessionRoomId', { kind: 'PRIMARY', staffId: 4 }],
    ['missing staffId', { kind: 'STANDBY', sessionId: 1 }],
    ['text id', { kind: 'PRIMARY', sessionRoomId: 'R20', staffId: 4 }],
    ['unknown kind', { kind: 'RESERVE', sessionId: 1, staffId: 4 }],
    ['empty body', {}],
  ])('returns 400 VALIDATION_ERROR for %s', async (_label, body) => {
    useWorld(db);

    const res = await add(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/rosters/draft/assignments/:id', () => {
  it('gives the assignment to an eligible person and logs from and to', async () => {
    useWorld(db, { rows });

    const res = await replace(104, { staffId: 5 });

    expect(res.status).toBe(200);
    expect(db.assignment.update).toHaveBeenCalledWith({
      where: { id: 104 },
      data: { staffId: 5, source: 'MANUAL' },
    });
    expect(res.body).toMatchObject({ id: 104, staff: { id: 5 }, source: 'MANUAL' });
    expect(db.changeLog.create.mock.calls[0][0].data).toMatchObject({
      action: 'ASSIGNMENT_REPLACED',
      versionId: DRAFT_ID,
      details: { assignmentId: 104, fromStaffId: 4, toStaffId: 5 },
    });
  });

  it('V7: refuses a replacement that introduces a conflict, with every reason, and saves nothing', async () => {
    // T-001 already invigilates S1 and may do only one duty a day, so R20 in S2 breaks two rules.
    useWorld(db, {
      rows,
      staff: [staff(1, { maxPerDay: 1 }), ...[2, 3, 4, 5].map((id) => staff(id))],
    });

    const res = await replace(105, { staffId: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RULE_VIOLATION');
    expect(res.body.error.details.reasons.map((r: { code: string }) => r.code)).toEqual([
      'OVERLAP',
      'MAX_PER_DAY',
    ]);
    expect(res.body.error.details.reasons[0].message).toContain('T-001');
    expect(nothingWritten(db)).toBe(true);
  });

  it('moves the session standby into the seat being replaced', async () => {
    useWorld(db);

    const res = await replace(102, { staffId: 3 });

    expect(res.status).toBe(200);
    expect(db.assignment.delete).toHaveBeenCalledWith({ where: { id: 103 } });
    expect(db.assignment.update).toHaveBeenCalledWith({
      where: { id: 102 },
      data: { staffId: 3, source: 'MANUAL' },
    });
  });

  it('refuses to change a published version with 409 VERSION_PUBLISHED (V10)', async () => {
    useWorld(db, { rows: [{ ...primary(201, 1, 1, 10), versionId: PUBLISHED_ID }] });

    const res = await replace(201, { staffId: 5 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('VERSION_PUBLISHED');
    expect(nothingWritten(db)).toBe(true);
  });

  it('returns 400 when the same person is chosen again', async () => {
    useWorld(db);

    const res = await replace(104, { staffId: 4 });

    expect(res.status).toBe(400);
    expect(nothingWritten(db)).toBe(true);
  });

  it('returns 404 for an unknown assignment', async () => {
    useWorld(db);

    const res = await replace(999, { staffId: 5 });

    expect(res.status).toBe(404);
  });

  it.each([
    ['missing staffId', 104, {}],
    ['text staffId', 104, { staffId: 'five' }],
    ['text id', 'abc', { staffId: 5 }],
  ])('returns 400 VALIDATION_ERROR for %s', async (_label, id, body) => {
    useWorld(db);

    const res = await replace(id, body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('DELETE /api/rosters/draft/assignments/:id', () => {
  it('removes a draft assignment and logs it', async () => {
    useWorld(db);

    const res = await remove(104);

    expect(res.status).toBe(204);
    expect(db.assignment.delete).toHaveBeenCalledWith({ where: { id: 104 } });
    expect(db.changeLog.create.mock.calls[0][0].data).toMatchObject({
      action: 'ASSIGNMENT_REMOVED',
      details: { assignmentId: 104, staffId: 4, sessionRoomId: 30, kind: 'PRIMARY' },
    });
  });

  it('refuses to remove from a published version (V10)', async () => {
    useWorld(db, { rows: [{ ...primary(201, 1, 1, 10), versionId: PUBLISHED_ID }] });

    const res = await remove(201);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('VERSION_PUBLISHED');
    expect(nothingWritten(db)).toBe(true);
  });

  it('returns 404 for an unknown assignment', async () => {
    useWorld(db);

    expect((await remove(999)).status).toBe(404);
  });
});
