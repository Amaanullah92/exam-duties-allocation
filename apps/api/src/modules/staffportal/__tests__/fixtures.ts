// Shared test data for the staff portal: a mocked Prisma client, tokens and a published snapshot
// that holds duties of several staff members.
import { signToken } from '../../../core/auth';

/** Builds the mocked client. Used inside jest.mock(), which cannot see imports, so it is required there. */
export function prismaMock() {
  const fn = () => jest.fn();
  return {
    prisma: {
      rosterVersion: { findFirst: fn() },
      assignment: { findMany: fn() },
      notification: {
        findMany: fn(),
        findFirst: fn(),
        count: fn(),
        update: fn(),
        updateMany: fn(),
      },
    },
  };
}

export type MockDb = ReturnType<typeof prismaMock>['prisma'];

/** The staff member calling the routes in most tests. */
export const ME = 1;
export const OTHER = 2;

export const myAuth = `Bearer ${signToken({ userId: 11, role: 'STAFF', staffId: ME })}`;
export const coordinatorAuth = `Bearer ${signToken({ userId: 1, role: 'COORDINATOR', staffId: null })}`;

type Kind = 'PRIMARY' | 'STANDBY';

/** One snapshot assignment, in the shape buildSnapshot stores. */
function row(
  id: number,
  staffId: number,
  kind: Kind,
  session: { id: number; date: string; startMin: number; endMin: number },
  room?: { id: number; name: string; course: string },
) {
  return {
    id,
    kind,
    source: 'AUTO',
    staff: { id: staffId, code: `T-00${staffId}`, name: `Teacher ${staffId}` },
    session,
    sessionRoom: room
      ? {
          id: room.id,
          room: { id: room.id, name: room.name },
          courseCode: room.course,
          courseTitle: `${room.course} title`,
        }
      : null,
  };
}

const S1 = { id: 1, date: '2027-01-12', startMin: 540, endMin: 660 }; // 09:00-11:00
const S2 = { id: 2, date: '2027-01-12', startMin: 720, endMin: 900 }; // 12:00-15:00
const S3 = { id: 3, date: '2027-01-11', startMin: 540, endMin: 630 }; // 09:00-10:30

/**
 * Version 2's snapshot. Rows are stored out of date order on purpose:
 * ME has a seat in S2, standby in S1 and a seat in S3 (earliest date); OTHER has a seat in S1.
 */
export const snapshotV2 = {
  versionNo: 2,
  counts: { assignments: 4, primary: 3, standby: 1, openSeats: 0, openStandby: 0 },
  assignments: [
    row(21, ME, 'PRIMARY', S2, { id: 20, name: 'Room 201', course: 'SEN-311' }),
    row(22, OTHER, 'PRIMARY', S1, { id: 10, name: 'Room 101', course: 'CSC-210' }),
    row(23, ME, 'STANDBY', S1),
    row(24, ME, 'PRIMARY', S3, { id: 30, name: 'Lab 1', course: 'SEN-220' }),
  ],
};

/** A published version row holding the given snapshot. */
export function published(id: number, versionNo: number, snapshot: unknown) {
  return {
    id,
    versionNo,
    status: 'PUBLISHED',
    basedOnId: null,
    createdById: 1,
    createdAt: new Date('2026-12-11T10:00:00Z'),
    publishedById: 1,
    publishedAt: new Date('2026-12-11T11:00:00Z'),
    snapshot,
  };
}

/** A stored notification row. */
export function notification(id: number, staffId: number, readAt: Date | null = null) {
  return {
    id,
    staffId,
    versionId: 5,
    message: `Message ${id}`,
    createdAt: new Date(`2026-12-1${id % 10}T10:00:00Z`),
    readAt,
  };
}
