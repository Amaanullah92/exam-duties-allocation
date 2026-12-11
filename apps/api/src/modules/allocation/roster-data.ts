// Loads one roster version and its master data from the database and turns the rows into
// engine inputs. Every allocation service reads the roster through here.
import {
  indexSessions,
  requiredFor,
  type AssignmentInput,
  type SessionIndex,
  type SessionInput,
  type SessionRoomInput,
  type StaffInput,
  type Target,
} from '@exam-duties/engine';
import type { Assignment, ExamSession, Prisma } from '../../generated/prisma/client';

/** The shared client or a transaction client; services accept either. */
export type Db = Prisma.TransactionClient;

const staffInclude = { unavailability: true } satisfies Prisma.StaffInclude;
const sessionRoomInclude = { room: true } satisfies Prisma.SessionRoomInclude;

export type StaffRow = Prisma.StaffGetPayload<{ include: typeof staffInclude }>;
export type SessionRoomRow = Prisma.SessionRoomGetPayload<{ include: typeof sessionRoomInclude }>;

/**
 * Database rows and the matching engine inputs for one version.
 * `assignments[i]` is the engine form of `assignmentRows[i]`.
 */
export type RosterData = {
  staffById: Map<number, StaffRow>;
  sessionById: Map<number, ExamSession>;
  sessionRoomById: Map<number, SessionRoomRow>;
  assignmentRows: Assignment[];
  staff: StaffInput[];
  sessions: SessionInput[];
  sessionIndex: SessionIndex;
  sessionRooms: SessionRoomInput[];
  assignments: AssignmentInput[];
};

/** Loads all staff (inactive too, so their old rows can still be checked), sessions, rooms and the version's assignments. */
export async function loadRosterData(db: Db, versionId: number): Promise<RosterData> {
  const [staffRows, sessionRows, sessionRoomRows, assignmentRows] = await Promise.all([
    db.staff.findMany({ include: staffInclude }),
    db.examSession.findMany(),
    db.sessionRoom.findMany({ include: sessionRoomInclude }),
    db.assignment.findMany({ where: { versionId }, orderBy: { id: 'asc' } }),
  ]);
  const sessions = sessionRows.map(toSessionInput);
  return {
    staffById: new Map(staffRows.map((s) => [s.id, s])),
    sessionById: new Map(sessionRows.map((s) => [s.id, s])),
    sessionRoomById: new Map(sessionRoomRows.map((r) => [r.id, r])),
    assignmentRows,
    staff: staffRows.map(toStaffInput).sort((a, b) => compareCodes(a.code, b.code)),
    sessions,
    sessionIndex: indexSessions(sessions),
    sessionRooms: sessionRoomRows.map(toSessionRoomInput),
    assignments: assignmentRows.map(toAssignmentInput),
  };
}

/** The engine view of a staff member. */
export function toStaffInput(row: StaffRow): StaffInput {
  return {
    id: row.id,
    code: row.code,
    maxDuties: row.maxDuties,
    maxPerDay: row.maxPerDay,
    active: row.active,
    unavailability: row.unavailability.map((u) => ({
      date: u.date,
      startMin: u.startMin,
      endMin: u.endMin,
    })),
  };
}

function toSessionInput(row: ExamSession): SessionInput {
  return {
    id: row.id,
    date: row.date,
    startMin: row.startMin,
    endMin: row.endMin,
    standbyCount: row.standbyCount,
  };
}

function toSessionRoomInput(row: SessionRoomRow): SessionRoomInput {
  return {
    id: row.id,
    sessionId: row.sessionId,
    required: requiredFor(row.requiredOverride, row.room.type),
  };
}

/** The engine view of an assignment row. */
export function toAssignmentInput(row: Assignment): AssignmentInput {
  return {
    staffId: row.staffId,
    sessionId: row.sessionId,
    sessionRoomId: row.sessionRoomId,
    kind: row.kind,
  };
}

/** The slot an assignment row occupies. */
export function targetOf(a: AssignmentInput): Target {
  return { sessionId: a.sessionId, sessionRoomId: a.sessionRoomId, kind: a.kind };
}

/** The staff member's engine input, or undefined if the id is unknown. */
export function findStaffInput(data: RosterData, staffId: number): StaffInput | undefined {
  return data.staff.find((s) => s.id === staffId);
}

/** Active staff only: the people who may be suggested or listed as candidates. */
export function activeStaff(data: RosterData): StaffInput[] {
  return data.staff.filter((s) => s.active);
}

/** The version's assignments except the row with this id (the one being replaced). */
export function assignmentsWithout(data: RosterData, assignmentId: number): AssignmentInput[] {
  return data.assignments.filter((_, i) => data.assignmentRows[i].id !== assignmentId);
}

/** The database row behind an engine assignment taken from data.assignments. */
export function rowOf(data: RosterData, assignment: AssignmentInput): Assignment {
  return data.assignmentRows[data.assignments.indexOf(assignment)];
}

/** Compares staff codes by character code, like the engine, so order never depends on locale. */
export function compareCodes(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Session order used in every list: date, start time, then id. */
export function compareSessions(a: ExamSession, b: ExamSession): number {
  return compareCodes(a.date, b.date) || a.startMin - b.startMin || a.id - b.id;
}
