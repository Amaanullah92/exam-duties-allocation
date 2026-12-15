// An in-memory stand-in for the Prisma client, used by the cancellation tests. Unlike a plain mock
// it keeps rows, so approve can revise, change and publish for real, and $transaction undoes every
// write when its callback throws, like the database does. Only the calls the services make exist.
import { signToken } from '../../../core/auth';

type Row = Record<string, unknown> & { id: number };
type Tables = {
  users: Row[];
  staff: Row[];
  examSessions: Row[];
  rooms: Row[];
  sessionRooms: Row[];
  versions: Row[];
  assignments: Row[];
  requests: Row[];
  notifications: Row[];
  changeLogs: Row[];
};

/** Staff ids used in the tests. T-001 asks to cancel; T-003 is standby in session 1. */
export const T1 = 1;
export const T2 = 2;
export const T3 = 3;
export const T4 = 4;
export const T5 = 5;

export const V1 = 1;
/** T-001's seat in Room 101, session 1, in version 1. */
export const T1_SEAT = 101;
/** T-003's standby row in session 1, version 1. */
export const T3_STANDBY = 103;

export const coordinatorAuth = `Bearer ${signToken({ userId: 1, role: 'COORDINATOR', staffId: null })}`;

/** A staff token; user ids are 10 + staff id. */
export function staffAuth(staffId: number): string {
  return `Bearer ${signToken({ userId: 10 + staffId, role: 'STAFF', staffId })}`;
}

function staffRow(id: number, overrides: Partial<Row> = {}): Row {
  return {
    id,
    userId: 10 + id,
    code: `T-00${id}`,
    name: `Teacher ${id}`,
    designation: 'Lecturer',
    department: 'SE',
    maxDuties: 8,
    maxPerDay: 2,
    active: true,
    ...overrides,
  };
}

function assignment(
  id: number,
  versionId: number,
  staffId: number,
  sessionId: number,
  sessionRoomId: number | null,
): Row {
  return {
    id,
    versionId,
    staffId,
    sessionId,
    sessionRoomId,
    kind: sessionRoomId === null ? 'STANDBY' : 'PRIMARY',
    source: 'AUTO',
  };
}

/**
 * Version 1, published. Session 1 (11 Jan, 09:00-11:00): T-001 in Room 101, T-002 in Room 102,
 * T-003 standby. Session 2 (11 Jan, 12:00-14:00): T-004 in Room 101, T-005 standby.
 */
export function initialTables(): Tables {
  const v1Rows = [
    assignment(T1_SEAT, V1, T1, 1, 10),
    assignment(102, V1, T2, 1, 11),
    assignment(T3_STANDBY, V1, T3, 1, null),
    assignment(104, V1, T4, 2, 20),
    assignment(105, V1, T5, 2, null),
  ];
  return {
    users: [
      { id: 1, email: 'coordinator@bahria.edu.pk', role: 'COORDINATOR' },
      ...[1, 2, 3, 4, 5].map((s) => ({ id: 10 + s, email: `t${s}@bahria.edu.pk`, role: 'STAFF' })),
    ],
    staff: [1, 2, 3, 4, 5].map((id) => staffRow(id)),
    examSessions: [
      { id: 1, date: '2027-01-11', startMin: 540, endMin: 660, standbyCount: 1 },
      { id: 2, date: '2027-01-11', startMin: 720, endMin: 840, standbyCount: 1 },
    ],
    rooms: [
      { id: 1, name: 'Room 101', type: 'CLASSROOM' },
      { id: 2, name: 'Room 102', type: 'CLASSROOM' },
    ],
    sessionRooms: [
      {
        id: 10,
        sessionId: 1,
        roomId: 1,
        courseCode: 'SEN-311',
        courseTitle: 'Software Construction',
        requiredOverride: null,
      },
      {
        id: 11,
        sessionId: 1,
        roomId: 2,
        courseCode: 'CSC-210',
        courseTitle: 'Databases',
        requiredOverride: null,
      },
      {
        id: 20,
        sessionId: 2,
        roomId: 1,
        courseCode: 'SEN-220',
        courseTitle: 'Requirements',
        requiredOverride: null,
      },
    ],
    versions: [
      {
        id: V1,
        versionNo: 1,
        status: 'PUBLISHED',
        basedOnId: null,
        createdById: 1,
        createdAt: new Date('2026-12-15T09:00:00Z'),
        publishedById: 1,
        publishedAt: new Date('2026-12-15T10:00:00Z'),
        // Only what the staff portal reads from a snapshot: ids, staff, kind and session room.
        snapshot: {
          versionNo: 1,
          assignments: v1Rows.map((r) => ({
            id: r.id,
            kind: r.kind,
            staff: { id: r.staffId },
            sessionRoom: r.sessionRoomId === null ? null : { id: r.sessionRoomId },
          })),
        },
      },
    ],
    assignments: v1Rows,
    requests: [],
    notifications: [],
    changeLogs: [],
  };
}

/** Builds the fake client. Used inside jest.mock(), which cannot see imports, so it is required there. */
export function fakePrisma() {
  let t = initialTables();
  const ids = { next: 1000 };
  const newId = () => ids.next++;

  const byId = (rows: Row[], id: unknown) => rows.find((r) => r.id === id) ?? null;
  const matches = (row: Row, where: Record<string, unknown> = {}) =>
    Object.entries(where).every(([k, v]) => row[k] === v);

  /** Refuses a second row for one person in one session of a version, like the unique index. */
  function insertAssignment(data: Row) {
    const clash = t.assignments.some(
      (a) =>
        a.versionId === data.versionId &&
        a.staffId === data.staffId &&
        a.sessionId === data.sessionId,
    );
    if (clash) throw Object.assign(new Error('Unique constraint'), { code: 'P2002' });
    t.assignments.push(data);
  }

  function withRequestRelations(r: Row) {
    const a = byId(t.assignments, r.assignmentId)!;
    const sr = byId(t.sessionRooms, a.sessionRoomId);
    return {
      ...r,
      staff: byId(t.staff, r.staffId),
      replacementStaff: byId(t.staff, r.replacementStaffId),
      decidedBy: byId(t.users, r.decidedById),
      assignment: {
        ...a,
        session: byId(t.examSessions, a.sessionId),
        sessionRoom: sr ? { ...sr, room: byId(t.rooms, sr.roomId) } : null,
      },
    };
  }

  const newest = (rows: Row[]) =>
    [...rows].sort(
      (a, b) => (b.createdAt as Date).getTime() - (a.createdAt as Date).getTime() || b.id - a.id,
    );

  const models = {
    staff: {
      // A test may set `unavailability` on a staff row; otherwise they are always available.
      findMany: jest.fn(async () =>
        t.staff.map((s) => ({ ...s, unavailability: s.unavailability ?? [] })),
      ),
    },
    examSession: { findMany: jest.fn(async () => t.examSessions) },
    sessionRoom: {
      findMany: jest.fn(async () =>
        t.sessionRooms.map((sr) => ({ ...sr, room: byId(t.rooms, sr.roomId) })),
      ),
    },
    rosterVersion: {
      findFirst: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const found = t.versions.filter((v) => matches(v, where));
        return found.sort((a, b) => (b.versionNo as number) - (a.versionNo as number))[0] ?? null;
      }),
      findUnique: jest.fn(async ({ where }: { where: Row }) => byId(t.versions, where.id)),
      findUniqueOrThrow: jest.fn(async ({ where }: { where: Row }) => byId(t.versions, where.id)!),
      aggregate: jest.fn(async () => ({
        _max: { versionNo: Math.max(0, ...t.versions.map((v) => v.versionNo as number)) },
      })),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: newId(),
          createdAt: new Date(),
          publishedById: null,
          publishedAt: null,
          snapshot: null,
          ...data,
        };
        t.versions.push(row);
        return row;
      }),
      updateMany: jest.fn(
        async ({ where, data }: { where: Row; data: Record<string, unknown> }) => {
          const found = t.versions.filter((v) => matches(v, where));
          for (const v of found) Object.assign(v, data);
          return { count: found.length };
        },
      ),
    },
    assignment: {
      findUnique: jest.fn(async ({ where }: { where: Row }) => byId(t.assignments, where.id)),
      findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
        t.assignments.filter((a) => matches(a, where)).sort((a, b) => a.id - b.id),
      ),
      createMany: jest.fn(async ({ data }: { data: Record<string, unknown>[] }) => {
        for (const d of data) insertAssignment({ id: newId(), ...d });
        return { count: data.length };
      }),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: newId(), ...data };
        insertAssignment(row);
        return row;
      }),
      delete: jest.fn(async ({ where }: { where: Row }) => {
        const row = byId(t.assignments, where.id)!;
        t.assignments = t.assignments.filter((a) => a.id !== where.id);
        return row;
      }),
    },
    cancellationRequest: {
      findUnique: jest.fn(async ({ where }: { where: Row }) => {
        const r = byId(t.requests, where.id);
        return r ? withRequestRelations(r) : null;
      }),
      findFirst: jest.fn(
        async ({
          where,
        }: {
          where: { staffId: number; status: string; assignment: { sessionRoomId: number | null } };
        }) =>
          t.requests.find(
            (r) =>
              r.staffId === where.staffId &&
              r.status === where.status &&
              byId(t.assignments, r.assignmentId)?.sessionRoomId === where.assignment.sessionRoomId,
          ) ?? null,
      ),
      findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
        newest(t.requests.filter((r) => matches(r, where))).map(withRequestRelations),
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: newId(),
          status: 'PENDING',
          createdAt: new Date(),
          decidedById: null,
          decidedAt: null,
          replacementStaffId: null,
          ...data,
        };
        t.requests.push(row);
        return withRequestRelations(row);
      }),
      updateMany: jest.fn(
        async ({ where, data }: { where: Row; data: Record<string, unknown> }) => {
          const found = t.requests.filter((r) => matches(r, where));
          for (const r of found) Object.assign(r, data);
          return { count: found.length };
        },
      ),
    },
    notification: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: newId(), createdAt: new Date(), readAt: null, ...data };
        t.notifications.push(row);
        return row;
      }),
      createMany: jest.fn(async ({ data }: { data: Record<string, unknown>[] }) => {
        for (const d of data)
          t.notifications.push({ id: newId(), createdAt: new Date(), readAt: null, ...d });
        return { count: data.length };
      }),
    },
    changeLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: newId(), at: new Date(), ...data };
        t.changeLogs.push(row);
        return row;
      }),
      findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
        t.changeLogs.filter((c) => matches(c, where)),
      ),
    },
    /** Test helpers, not part of Prisma: read and change the tables directly. */
    tables: () => t,
    reset: () => {
      t = initialTables();
      ids.next = 1000;
    },
  };
  const prisma = {
    ...models,
    /** Runs the callback; on a throw, every table goes back to how it was before. */
    $transaction: jest.fn(async (fn: (tx: typeof models) => Promise<unknown>) => {
      const before = structuredClone(t);
      try {
        return await fn(models);
      } catch (err) {
        t = before;
        throw err;
      }
    }),
  };
  return { prisma };
}

export type FakeDb = ReturnType<typeof fakePrisma>['prisma'];
