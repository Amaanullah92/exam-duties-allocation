// Shared test data and a mocked Prisma client for the publishing tests. Staff, sessions and rooms
// come from the allocation fixtures; this file adds several versions and their assignments.
// The real engine runs; only the database is replaced.
import { sessionRooms, sessions, staff } from '../../allocation/__tests__/fixtures';

export { coordinatorAuth, staffAuth, staff } from '../../allocation/__tests__/fixtures';

/** Builds the mocked client. Used inside jest.mock(), which cannot see imports, so it is required there. */
export function prismaMock() {
  const fn = () => jest.fn();
  return {
    prisma: {
      $transaction: fn(),
      rosterVersion: {
        findFirst: fn(),
        findUnique: fn(),
        findUniqueOrThrow: fn(),
        findMany: fn(),
        create: fn(),
        update: fn(),
        updateMany: fn(),
        delete: fn(),
        deleteMany: fn(),
        aggregate: fn(),
      },
      staff: { findMany: fn() },
      examSession: { findMany: fn() },
      sessionRoom: { findMany: fn() },
      assignment: {
        findMany: fn(),
        createMany: fn(),
        update: fn(),
        updateMany: fn(),
        delete: fn(),
        deleteMany: fn(),
      },
      notification: { createMany: fn() },
      changeLog: { create: fn(), findMany: fn(), count: fn() },
    },
  };
}

export type MockDb = ReturnType<typeof prismaMock>['prisma'];

export const V1_ID = 4;
export const V2_ID = 5;

type VersionRow = {
  id: number;
  versionNo: number;
  status: 'DRAFT' | 'PUBLISHED';
  basedOnId: number | null;
  createdById: number;
  createdAt: Date;
  publishedById: number | null;
  publishedAt: Date | null;
  snapshot: unknown;
};

/** A version row; DRAFT unless overridden. */
export function version(id: number, versionNo: number, overrides: Partial<VersionRow> = {}) {
  return {
    id,
    versionNo,
    status: 'DRAFT',
    basedOnId: null,
    createdById: 1,
    createdAt: new Date('2026-12-11T10:00:00Z'),
    publishedById: null,
    publishedAt: null,
    snapshot: null,
    ...overrides,
  } as VersionRow;
}

/** Version 1, already published. */
export const publishedV1 = version(V1_ID, 1, {
  status: 'PUBLISHED',
  publishedById: 1,
  publishedAt: new Date('2026-12-11T11:00:00Z'),
});

/** Version 2, a draft revised from version 1. */
export const draftV2 = version(V2_ID, 2, { basedOnId: V1_ID });

type AssignmentRow = {
  id: number;
  versionId: number;
  staffId: number;
  sessionId: number;
  sessionRoomId: number | null;
  kind: 'PRIMARY' | 'STANDBY';
  source: 'AUTO' | 'MANUAL';
};

/** A primary seat of a version. */
export function seat(
  id: number,
  versionId: number,
  staffId: number,
  sessionId: number,
  sessionRoomId: number,
): AssignmentRow {
  return { id, versionId, staffId, sessionId, sessionRoomId, kind: 'PRIMARY', source: 'AUTO' };
}

/** A standby position of a version. */
export function standbyRow(
  id: number,
  versionId: number,
  staffId: number,
  sessionId: number,
): AssignmentRow {
  return {
    id,
    versionId,
    staffId,
    sessionId,
    sessionRoomId: null,
    kind: 'STANDBY',
    source: 'AUTO',
  };
}

/**
 * A complete roster with no conflicts and no vacancies (5 seats, 1 standby):
 * T-001 in R10 (S1) and R30 (S3), T-002 and T-003 in the lab R11 (S1), T-004 standby in S1,
 * T-005 in R20 (S2).
 */
export function fullRoster(versionId: number, firstId = 100): AssignmentRow[] {
  return [
    seat(firstId + 1, versionId, 1, 1, 10),
    seat(firstId + 2, versionId, 2, 1, 11),
    seat(firstId + 3, versionId, 3, 1, 11),
    standbyRow(firstId + 4, versionId, 4, 1),
    seat(firstId + 5, versionId, 5, 2, 20),
    seat(firstId + 6, versionId, 1, 3, 30),
  ];
}

type World = {
  versions: VersionRow[];
  rows: AssignmentRow[];
  staff?: ReturnType<typeof staff>[];
};

/**
 * Points every mocked read at the given versions and rows, and makes writes echo their input.
 * $transaction runs its callback with the same mock, like an interactive transaction.
 */
export function useWorld(db: MockDb, world: World) {
  const byId = (id: number) => world.versions.find((v) => v.id === id) ?? null;

  db.$transaction.mockImplementation((fn: (tx: MockDb) => unknown) => fn(db));
  db.rosterVersion.findFirst.mockImplementation(({ where }) => {
    const matching = world.versions
      .filter((v) => v.status === where.status)
      .sort((a, b) => b.versionNo - a.versionNo);
    return Promise.resolve(matching[0] ?? null);
  });
  db.rosterVersion.findUnique.mockImplementation(({ where }) => Promise.resolve(byId(where.id)));
  db.rosterVersion.findUniqueOrThrow.mockImplementation(({ where }) =>
    Promise.resolve(byId(where.id)),
  );
  db.rosterVersion.create.mockImplementation(({ data }) =>
    Promise.resolve(version(99, data.versionNo, data)),
  );
  db.rosterVersion.updateMany.mockResolvedValue({ count: 1 });
  db.rosterVersion.aggregate.mockResolvedValue({
    _max: { versionNo: Math.max(0, ...world.versions.map((v) => v.versionNo)) },
  });
  db.staff.findMany.mockResolvedValue(world.staff ?? [1, 2, 3, 4, 5].map((id) => staff(id)));
  db.examSession.findMany.mockResolvedValue(sessions);
  db.sessionRoom.findMany.mockResolvedValue(sessionRooms);
  db.assignment.findMany.mockImplementation(({ where }) =>
    Promise.resolve(world.rows.filter((r) => r.versionId === where.versionId)),
  );
  db.assignment.createMany.mockImplementation(({ data }) =>
    Promise.resolve({ count: data.length }),
  );
  db.notification.createMany.mockImplementation(({ data }) =>
    Promise.resolve({ count: data.length }),
  );
  db.changeLog.create.mockResolvedValue({});
}

/** The ChangeLog rows written, in order. */
export function loggedRows(db: MockDb): { action: string; versionId: number; details: unknown }[] {
  return db.changeLog.create.mock.calls.map((call) => call[0].data);
}

/** True when no write mock was called: the "nothing saved" check. */
export function nothingWritten(db: MockDb): boolean {
  const writes = [
    db.rosterVersion.create,
    db.rosterVersion.update,
    db.rosterVersion.updateMany,
    db.rosterVersion.delete,
    db.rosterVersion.deleteMany,
    db.assignment.createMany,
    db.assignment.update,
    db.assignment.updateMany,
    db.assignment.delete,
    db.assignment.deleteMany,
    db.notification.createMany,
    db.changeLog.create,
  ];
  return writes.every((m) => m.mock.calls.length === 0);
}
