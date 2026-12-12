// POST /api/rosters/revise: a new draft copied from the latest published version, the 409s,
// and proof that the published version itself is never changed (BR-11).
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
  useWorld,
  V1_ID,
  version,
  type MockDb,
} from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();

function revise() {
  return request(app).post('/api/rosters/revise').set('Authorization', coordinatorAuth);
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe('POST /api/rosters/revise', () => {
  it('creates the next draft based on the latest published version and copies its assignments', async () => {
    const older = version(3, 1, { status: 'PUBLISHED' });
    const latest = { ...publishedV1, versionNo: 2 };
    useWorld(db, { versions: [older, latest], rows: fullRoster(V1_ID) });

    const res = await revise();

    expect(res.status).toBe(201);
    expect(db.rosterVersion.create).toHaveBeenCalledWith({
      data: { versionNo: 3, status: 'DRAFT', basedOnId: V1_ID, createdById: 1 },
    });
    const copied = db.assignment.createMany.mock.calls[0][0].data;
    expect(copied).toEqual(
      fullRoster(V1_ID).map(({ staffId, sessionId, sessionRoomId, kind, source }) => ({
        versionId: 99,
        staffId,
        sessionId,
        sessionRoomId,
        kind,
        source,
      })),
    );
    expect(res.body).toMatchObject({
      version: { id: 99, versionNo: 3, status: 'DRAFT', basedOnId: V1_ID },
      basedOnVersionNo: 2,
      copied: 6,
    });
    expect(loggedRows(db)).toEqual([
      {
        actorId: 1,
        action: 'DRAFT_CREATED',
        versionId: 99,
        details: { versionNo: 3, basedOnVersionId: V1_ID, copied: 6 },
      },
    ]);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it('never updates or deletes the published version or its assignments (V10)', async () => {
    useWorld(db, { versions: [publishedV1], rows: fullRoster(V1_ID) });

    await revise();

    expect(db.rosterVersion.update).not.toHaveBeenCalled();
    expect(db.rosterVersion.updateMany).not.toHaveBeenCalled();
    expect(db.rosterVersion.delete).not.toHaveBeenCalled();
    expect(db.assignment.update).not.toHaveBeenCalled();
    expect(db.assignment.updateMany).not.toHaveBeenCalled();
    expect(db.assignment.delete).not.toHaveBeenCalled();
    expect(db.assignment.deleteMany).not.toHaveBeenCalled();
  });

  it('refuses with 409 DRAFT_EXISTS when a draft already exists', async () => {
    useWorld(db, { versions: [publishedV1, draftV2], rows: [] });

    const res = await revise();

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DRAFT_EXISTS');
    expect(nothingWritten(db)).toBe(true);
  });

  it('refuses with 409 NOTHING_PUBLISHED when no version is published', async () => {
    useWorld(db, { versions: [], rows: [] });

    const res = await revise();

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOTHING_PUBLISHED');
    expect(nothingWritten(db)).toBe(true);
  });

  it('turns a race on the one-draft index into 409 CONFLICT', async () => {
    useWorld(db, { versions: [publishedV1], rows: fullRoster(V1_ID) });
    db.rosterVersion.create.mockRejectedValue(
      Object.assign(new Error('unique'), { code: 'P2002' }),
    );

    const res = await revise();

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });
});
