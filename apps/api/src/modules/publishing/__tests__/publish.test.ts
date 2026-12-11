// POST /api/rosters/publish: the snapshot, the PUBLISHED status, the conflict and no-draft 409s,
// vacancies as a warning, and notifications only for staff whose duties changed.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import {
  coordinatorAuth,
  draftV2,
  fullRoster,
  loggedRows,
  nothingWritten,
  publishedV1,
  seat,
  staff,
  useWorld,
  V1_ID,
  V2_ID,
  version,
  type MockDb,
} from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();

function publish() {
  return request(app).post('/api/rosters/publish').set('Authorization', coordinatorAuth);
}

/** The data passed to rosterVersion.updateMany by markPublished. */
function publishUpdate() {
  return db.rosterVersion.updateMany.mock.calls[0][0];
}

const firstDraft = version(V1_ID, 1);

beforeEach(() => {
  jest.resetAllMocks();
});

describe('POST /api/rosters/publish', () => {
  it('publishes the draft in one transaction and logs VERSION_PUBLISHED', async () => {
    useWorld(db, { versions: [firstDraft], rows: fullRoster(V1_ID) });

    const res = await publish();

    expect(res.status).toBe(200);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    const update = publishUpdate();
    // Only a row that is still DRAFT can match, so a published version is never touched.
    expect(update.where).toEqual({ id: V1_ID, status: 'DRAFT' });
    expect(update.data).toMatchObject({ status: 'PUBLISHED', publishedById: 1 });
    expect(update.data.publishedAt).toBeInstanceOf(Date);
    expect(res.body.version).toMatchObject({ id: V1_ID, versionNo: 1, status: 'PUBLISHED' });
    expect(res.body.warning).toBeNull();
    expect(loggedRows(db)).toEqual([
      {
        actorId: 1,
        action: 'VERSION_PUBLISHED',
        versionId: V1_ID,
        details: { versionNo: 1, basedOnVersionId: null, changedStaff: [] },
      },
    ]);
  });

  it('freezes names, codes, rooms, courses, dates, times and kinds in the snapshot', async () => {
    useWorld(db, { versions: [firstDraft], rows: fullRoster(V1_ID) });

    await publish();

    const snapshot = publishUpdate().data.snapshot;
    expect(snapshot.versionNo).toBe(1);
    expect(snapshot.counts).toEqual({
      assignments: 6,
      primary: 5,
      standby: 1,
      openSeats: 0,
      openStandby: 0,
    });
    expect(snapshot.assignments[0]).toEqual({
      id: 101,
      kind: 'PRIMARY',
      source: 'AUTO',
      staff: { id: 1, code: 'T-001', name: 'Teacher 1' },
      session: { id: 1, date: '2027-01-12', startMin: 540, endMin: 720 },
      sessionRoom: {
        id: 10,
        room: { id: 1, name: 'Room 1' },
        courseCode: 'CS-10',
        courseTitle: 'Course 10',
      },
    });
    const standby = snapshot.assignments.find((a: { kind: string }) => a.kind === 'STANDBY');
    expect(standby).toMatchObject({ staff: { code: 'T-004' }, sessionRoom: null });
  });

  it('sends no notifications on the first publish (no earlier version)', async () => {
    useWorld(db, { versions: [firstDraft], rows: fullRoster(V1_ID) });

    const res = await publish();

    expect(db.notification.createMany).not.toHaveBeenCalled();
    expect(res.body.changedStaffIds).toEqual([]);
  });

  it('refuses with 409 DRAFT_HAS_CONFLICTS and saves nothing when a row breaks a rule', async () => {
    useWorld(db, {
      versions: [firstDraft],
      rows: fullRoster(V1_ID),
      staff: [1, 2, 3, 4, 5].map((id) => staff(id, { active: id !== 2 })),
    });

    const res = await publish();

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DRAFT_HAS_CONFLICTS');
    expect(res.body.error.details.conflicts[0].assignment.staff.code).toBe('T-002');
    expect(res.body.error.details.conflicts[0].reasons[0].code).toBe('INACTIVE');
    expect(nothingWritten(db)).toBe(true);
  });

  it('refuses with 409 NO_DRAFT when there is no draft', async () => {
    useWorld(db, { versions: [publishedV1], rows: fullRoster(V1_ID) });

    const res = await publish();

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_DRAFT');
    expect(nothingWritten(db)).toBe(true);
  });

  it('allows open seats but returns them as a warning', async () => {
    // Without T-005's row, R20 in S2 has an open seat.
    const rows = fullRoster(V1_ID).filter((r) => r.staffId !== 5);
    useWorld(db, { versions: [firstDraft], rows });

    const res = await publish();

    expect(res.status).toBe(200);
    expect(res.body.warning).toEqual({ openSeats: 1, openStandby: 0 });
    expect(publishUpdate().data.snapshot.counts.openSeats).toBe(1);
  });

  it('notifies only the staff whose duties changed since the base version', async () => {
    // Version 2 gives R30 (S3) to T-003 instead of T-001; everyone else is unchanged.
    const v2Rows = fullRoster(V2_ID, 200).map((r) =>
      r.sessionRoomId === 30 ? seat(r.id, V2_ID, 3, 3, 30) : r,
    );
    useWorld(db, { versions: [publishedV1, draftV2], rows: [...fullRoster(V1_ID), ...v2Rows] });

    const res = await publish();

    expect(res.status).toBe(200);
    expect(res.body.changedStaffIds).toEqual([1, 3]);
    const notifications = db.notification.createMany.mock.calls[0][0].data;
    expect(notifications.map((n: { staffId: number }) => n.staffId)).toEqual([1, 3]);
    expect(notifications[0]).toEqual({
      staffId: 1,
      versionId: V2_ID,
      message: 'Roster version 2 is published. Your duties changed: 0 added, 1 removed.',
    });
    expect(notifications[1].message).toContain('1 added, 0 removed');
    expect(loggedRows(db)[0].details).toEqual({
      versionNo: 2,
      basedOnVersionId: V1_ID,
      changedStaff: [
        { staffId: 1, added: 0, removed: 1 },
        { staffId: 3, added: 1, removed: 0 },
      ],
    });
  });

  it('writes no notifications when a revision is published unchanged', async () => {
    useWorld(db, {
      versions: [publishedV1, draftV2],
      rows: [...fullRoster(V1_ID), ...fullRoster(V2_ID, 200)],
    });

    const res = await publish();

    expect(res.status).toBe(200);
    expect(res.body.changedStaffIds).toEqual([]);
    expect(db.notification.createMany).not.toHaveBeenCalled();
  });

  it('refuses with 409 VERSION_PUBLISHED when the draft was published a moment ago (V10)', async () => {
    useWorld(db, { versions: [firstDraft], rows: fullRoster(V1_ID) });
    // The conditional update matched nothing: the row is no longer a DRAFT.
    db.rosterVersion.updateMany.mockResolvedValue({ count: 0 });

    const res = await publish();

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('VERSION_PUBLISHED');
    expect(db.changeLog.create).not.toHaveBeenCalled();
    expect(db.notification.createMany).not.toHaveBeenCalled();
  });
});
