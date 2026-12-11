// Shared test data and a mocked Prisma client for the draft roster tests.
// The real engine runs; only the database is replaced.
import { signToken } from '../../../core/auth';

/** Builds the mocked client. Used inside jest.mock(), which cannot see imports, so it is required there. */
export function prismaMock() {
  const fn = () => jest.fn();
  return {
    prisma: {
      $transaction: fn(),
      rosterVersion: { findFirst: fn(), create: fn() },
      staff: { findMany: fn() },
      examSession: { findMany: fn() },
      sessionRoom: { findMany: fn() },
      assignment: {
        findMany: fn(),
        findUnique: fn(),
        create: fn(),
        createMany: fn(),
        update: fn(),
        delete: fn(),
        deleteMany: fn(),
      },
      changeLog: { create: fn() },
    },
  };
}

export type MockDb = ReturnType<typeof prismaMock>['prisma'];

export const coordinatorAuth = `Bearer ${signToken({ userId: 1, role: 'COORDINATOR', staffId: null })}`;
export const staffAuth = `Bearer ${signToken({ userId: 2, role: 'STAFF', staffId: 7 })}`;

export const DAY1 = '2027-01-12';
export const DAY2 = '2027-01-13';

type StaffRow = {
  id: number;
  userId: number;
  code: string;
  name: string;
  designation: string;
  department: string;
  maxDuties: number;
  maxPerDay: number;
  active: boolean;
  unavailability: {
    id: number;
    staffId: number;
    date: string;
    startMin: number;
    endMin: number;
    note: null;
  }[];
};

/** Active staff member T-00<id> with default limits (8 total, 2 per day). */
export function staff(id: number, overrides: Partial<StaffRow> = {}): StaffRow {
  return {
    id,
    userId: 100 + id,
    code: `T-00${id}`,
    name: `Teacher ${id}`,
    designation: 'Lecturer',
    department: 'SE',
    maxDuties: 8,
    maxPerDay: 2,
    active: true,
    unavailability: [],
    ...overrides,
  };
}

/** An unavailability row for staff `staffId`. */
export function busy(staffId: number, date: string, startMin: number, endMin: number) {
  return { id: 900 + staffId, staffId, date, startMin, endMin, note: null };
}

// S1 and S2 overlap (09:00-12:00 and 11:30-13:30, V2). S3 is the next day.
export const sessions = [
  { id: 1, date: DAY1, startMin: 540, endMin: 720, label: null, standbyCount: 1 },
  { id: 2, date: DAY1, startMin: 690, endMin: 810, label: null, standbyCount: 0 },
  { id: 3, date: DAY2, startMin: 540, endMin: 660, label: null, standbyCount: 0 },
];

const classroom = (id: number) => ({ id, name: `Room ${id}`, type: 'CLASSROOM', capacity: 40 });
const lab = { id: 2, name: 'Lab 1', type: 'LAB', capacity: 30 };

function sessionRoom(id: number, sessionId: number, room: { id: number }) {
  return {
    id,
    sessionId,
    roomId: room.id,
    courseCode: `CS-${id}`,
    courseTitle: `Course ${id}`,
    requiredOverride: null,
    room,
  };
}

// R10 needs 1, the lab R11 needs 2, R20 and R30 need 1: 5 primary seats and 1 standby position.
export const sessionRooms = [
  sessionRoom(10, 1, classroom(1)),
  sessionRoom(11, 1, lab),
  sessionRoom(20, 2, classroom(3)),
  sessionRoom(30, 3, classroom(4)),
];

export const DRAFT_ID = 5;
export const PUBLISHED_ID = 4;

export const draft = {
  id: DRAFT_ID,
  versionNo: 2,
  status: 'DRAFT',
  basedOnId: null,
  createdById: 1,
  createdAt: new Date('2026-12-11T10:00:00Z'),
  publishedById: null,
  publishedAt: null,
  snapshot: null,
};

export const published = { ...draft, id: PUBLISHED_ID, versionNo: 1, status: 'PUBLISHED' };

type AssignmentRow = {
  id: number;
  versionId: number;
  staffId: number;
  sessionId: number;
  sessionRoomId: number | null;
  kind: 'PRIMARY' | 'STANDBY';
  source: string;
};

export function primary(
  id: number,
  staffId: number,
  sessionId: number,
  sessionRoomId: number,
): AssignmentRow {
  return {
    id,
    versionId: DRAFT_ID,
    staffId,
    sessionId,
    sessionRoomId,
    kind: 'PRIMARY',
    source: 'AUTO',
  };
}

export function standby(id: number, staffId: number, sessionId: number): AssignmentRow {
  return {
    id,
    versionId: DRAFT_ID,
    staffId,
    sessionId,
    sessionRoomId: null,
    kind: 'STANDBY',
    source: 'AUTO',
  };
}

/**
 * A draft with an open seat in the lab (R11) and in R20:
 * 101 T-001 in R10, 102 T-002 in R11, 103 T-003 on standby in S1, 104 T-004 in R30.
 */
export const baseRows = [
  primary(101, 1, 1, 10),
  primary(102, 2, 1, 11),
  standby(103, 3, 1),
  primary(104, 4, 3, 30),
];

type World = {
  staff?: StaffRow[];
  rows?: AssignmentRow[];
  draft?: typeof draft | null;
  published?: typeof published | null;
};

/**
 * Points every mocked read at the given data and makes writes echo their input.
 * $transaction runs its callback with the same mock, like an interactive transaction.
 */
export function useWorld(db: MockDb, world: World = {}) {
  const staffRows = world.staff ?? [1, 2, 3, 4, 5].map((id) => staff(id));
  const rows = world.rows ?? baseRows;
  const draftRow = world.draft === undefined ? draft : world.draft;
  const publishedRow = world.published ?? null;

  db.$transaction.mockImplementation((fn: (tx: MockDb) => unknown) => fn(db));
  db.rosterVersion.findFirst.mockImplementation(({ where }) =>
    Promise.resolve(where.status === 'DRAFT' ? draftRow : publishedRow),
  );
  db.rosterVersion.create.mockImplementation(({ data }) =>
    Promise.resolve({ ...draft, ...data, id: DRAFT_ID }),
  );
  db.staff.findMany.mockResolvedValue(staffRows);
  db.examSession.findMany.mockResolvedValue(sessions);
  db.sessionRoom.findMany.mockResolvedValue(sessionRooms);
  db.assignment.findMany.mockResolvedValue(rows);
  db.assignment.findUnique.mockImplementation(({ where }) => {
    const row = rows.find((r) => r.id === where.id);
    if (!row) return Promise.resolve(null);
    const version = row.versionId === PUBLISHED_ID ? published : draft;
    return Promise.resolve({ ...row, version });
  });
  db.assignment.create.mockImplementation(({ data }) => Promise.resolve({ id: 999, ...data }));
  db.assignment.createMany.mockImplementation(({ data }) =>
    Promise.resolve({ count: data.length }),
  );
  db.assignment.update.mockImplementation(({ where, data }) =>
    Promise.resolve({ ...rows.find((r) => r.id === where.id), ...data }),
  );
  db.assignment.delete.mockResolvedValue({});
  db.assignment.deleteMany.mockResolvedValue({ count: rows.length });
  db.changeLog.create.mockResolvedValue({});
}

/** The rows passed to assignment.createMany in the first call. */
export function createdRows(db: MockDb): AssignmentRow[] {
  return db.assignment.createMany.mock.calls[0][0].data;
}

/** The ChangeLog actions written, in order. */
export function loggedActions(db: MockDb): string[] {
  return db.changeLog.create.mock.calls.map((call) => call[0].data.action);
}

/** True when no write mock was called: the "nothing saved" check for V7. */
export function nothingWritten(db: MockDb): boolean {
  const writes = [
    db.assignment.create,
    db.assignment.createMany,
    db.assignment.update,
    db.assignment.delete,
    db.assignment.deleteMany,
    db.changeLog.create,
    db.rosterVersion.create,
  ];
  return writes.every((m) => m.mock.calls.length === 0);
}
