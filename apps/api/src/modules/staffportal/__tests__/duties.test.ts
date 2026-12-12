// GET /api/me/duties: only the caller's duties from the latest published snapshot, sorted, with
// totals that leave standby out, and the empty states.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import { myAuth, published, snapshotV2, type MockDb } from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();

function myDuties() {
  return request(app).get('/api/me/duties').set('Authorization', myAuth);
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe('GET /api/me/duties', () => {
  it('returns only the caller’s duties from the latest published version, sorted by date and time', async () => {
    db.rosterVersion.findFirst.mockResolvedValue(published(5, 2, snapshotV2));

    const res = await myDuties();

    expect(res.status).toBe(200);
    expect(db.rosterVersion.findFirst).toHaveBeenCalledWith({
      where: { status: 'PUBLISHED' },
      orderBy: { versionNo: 'desc' },
    });
    // Rows 24 (11 Jan), 23 (12 Jan 09:00, standby), 21 (12 Jan 12:00); OTHER's row 22 is left out.
    expect(res.body.duties.map((d: { assignmentId: number }) => d.assignmentId)).toEqual([
      24, 23, 21,
    ]);
    expect(res.body.duties[0]).toEqual({
      assignmentId: 24,
      kind: 'PRIMARY',
      source: 'AUTO',
      date: '2027-01-11',
      startMin: 540,
      endMin: 630,
      room: 'Lab 1',
      courseCode: 'SEN-220',
      courseTitle: 'SEN-220 title',
    });
    expect(res.body.version).toMatchObject({ id: 5, versionNo: 2 });
    expect(res.body.message).toBeNull();
  });

  it('shows standby without a room and leaves it out of the duty count and hours', async () => {
    db.rosterVersion.findFirst.mockResolvedValue(published(5, 2, snapshotV2));

    const res = await myDuties();

    const standby = res.body.duties.find((d: { kind: string }) => d.kind === 'STANDBY');
    expect(standby).toMatchObject({ room: null, courseCode: null, courseTitle: null });
    // Primary: 1.5 h (S3) + 3 h (S2). The 2 h standby in S1 does not count (BR-09).
    expect(res.body.totals).toEqual({ duties: 2, hours: 4.5, standby: 1 });
  });

  it('reads the frozen snapshot, never the live assignment rows', async () => {
    db.rosterVersion.findFirst.mockResolvedValue(published(5, 2, snapshotV2));

    await myDuties();

    expect(db.assignment.findMany).not.toHaveBeenCalled();
  });

  it('returns an empty result with a message when nothing is published yet', async () => {
    db.rosterVersion.findFirst.mockResolvedValue(null);

    const res = await myDuties();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      version: null,
      duties: [],
      totals: { duties: 0, hours: 0, standby: 0 },
      message: 'No roster has been published yet.',
    });
  });

  it('says so when a roster is published but the caller has no duties in it', async () => {
    const onlyOther = {
      ...snapshotV2,
      assignments: snapshotV2.assignments.filter((a) => a.staff.id !== 1),
    };
    db.rosterVersion.findFirst.mockResolvedValue(published(5, 2, onlyOther));

    const res = await myDuties();

    expect(res.body.duties).toEqual([]);
    expect(res.body.totals).toEqual({ duties: 0, hours: 0, standby: 0 });
    expect(res.body.message).toBe('You have no duties in roster version 2.');
  });
});
