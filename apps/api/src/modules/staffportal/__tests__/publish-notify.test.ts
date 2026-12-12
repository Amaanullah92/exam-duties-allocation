// POST /api/rosters/publish tells the changed staff in real time: notifyStaff gets exactly the
// changedStaffIds after a successful publish, and is not called when publishing fails.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import { notifyStaff } from '../../../core/socket';
import {
  coordinatorAuth,
  draftV2,
  fullRoster,
  publishedV1,
  seat,
  useWorld,
  V1_ID,
  V2_ID,
  type MockDb,
} from '../../publishing/__tests__/fixtures';

jest.mock('../../../core/prisma', () =>
  jest.requireActual('../../publishing/__tests__/fixtures').prismaMock(),
);
jest.mock('../../../core/socket', () => ({ notifyStaff: jest.fn() }));

const db = prisma as unknown as MockDb;
const app = createApp();

function publish() {
  return request(app).post('/api/rosters/publish').set('Authorization', coordinatorAuth);
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe('POST /api/rosters/publish and duties:revised', () => {
  it('calls notifyStaff once with the staff whose duties changed', async () => {
    // Version 2 gives R30 (S3) to T-003 instead of T-001.
    const v2Rows = fullRoster(V2_ID, 200).map((r) =>
      r.sessionRoomId === 30 ? seat(r.id, V2_ID, 3, 3, 30) : r,
    );
    useWorld(db, { versions: [publishedV1, draftV2], rows: [...fullRoster(V1_ID), ...v2Rows] });

    const res = await publish();

    expect(res.status).toBe(200);
    expect(notifyStaff).toHaveBeenCalledTimes(1);
    expect(notifyStaff).toHaveBeenCalledWith([1, 3], {
      versionNo: 2,
      message: 'Roster version 2 is published. Your duties changed.',
    });
  });

  it('does not call notifyStaff when the publish is refused', async () => {
    useWorld(db, { versions: [publishedV1], rows: fullRoster(V1_ID) });

    const res = await publish();

    expect(res.status).toBe(409);
    expect(notifyStaff).not.toHaveBeenCalled();
  });
});
