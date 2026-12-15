// Shared pieces of the cancellation services: how a request is loaded and shown, its 404/409
// errors, and how its duty is found again in a later roster version.
import { formatRange } from '@exam-duties/engine';
import type { Prisma } from '../../generated/prisma/client';
import { AppError, notFound } from '../../core/errors';
import type { Db } from '../allocation/roster-data';
import type { SessionView, StaffRef } from '../allocation/roster-views';

/** The relations every cancellation answer needs. */
export const requestInclude = {
  staff: true,
  replacementStaff: true,
  decidedBy: true,
  assignment: { include: { session: true, sessionRoom: { include: { room: true } } } },
} satisfies Prisma.CancellationRequestInclude;

export type RequestRow = Prisma.CancellationRequestGetPayload<{ include: typeof requestInclude }>;

/** The duty a request is about, as the screens show it. */
export type DutyView = {
  assignmentId: number;
  versionId: number;
  session: SessionView;
  room: string | null;
  courseCode: string | null;
  courseTitle: string | null;
};

/** One cancellation request as both portals show it. */
export type CancellationView = {
  id: number;
  status: RequestRow['status'];
  reason: string;
  createdAt: Date;
  staff: StaffRef;
  duty: DutyView;
  replacement: StaffRef | null;
  decidedBy: string | null;
  decidedAt: Date | null;
  note: string | null;
};

/** A request row turned into the JSON the screens use. `note` comes from the change log. */
export function toCancellationView(row: RequestRow, note: string | null = null): CancellationView {
  const { assignment } = row;
  return {
    id: row.id,
    status: row.status,
    reason: row.reason,
    createdAt: row.createdAt,
    staff: { id: row.staff.id, code: row.staff.code, name: row.staff.name },
    duty: {
      assignmentId: assignment.id,
      versionId: assignment.versionId,
      session: {
        id: assignment.session.id,
        date: assignment.session.date,
        startMin: assignment.session.startMin,
        endMin: assignment.session.endMin,
      },
      room: assignment.sessionRoom?.room.name ?? null,
      courseCode: assignment.sessionRoom?.courseCode ?? null,
      courseTitle: assignment.sessionRoom?.courseTitle ?? null,
    },
    replacement: row.replacementStaff
      ? {
          id: row.replacementStaff.id,
          code: row.replacementStaff.code,
          name: row.replacementStaff.name,
        }
      : null,
    decidedBy: row.decidedBy?.email ?? null,
    decidedAt: row.decidedAt,
    note,
  };
}

/** "SEN-311 in Room 101, 2027-01-11 09:00-11:00": the duty in one line for messages. */
export function dutyText(duty: DutyView): string {
  const place = duty.room ? `${duty.courseCode ?? ''} in ${duty.room}`.trim() : 'standby';
  return `${place}, ${formatRange(duty.session)}`;
}

/**
 * The reject notes of the given requests. There is no column for the note, so it is read from
 * the request's CANCELLATION_REJECTED change log row.
 */
export async function rejectNotes(db: Db, requestIds: number[]): Promise<Map<number, string>> {
  const notes = new Map<number, string>();
  if (requestIds.length === 0) return notes;
  const rows = await db.changeLog.findMany({ where: { action: 'CANCELLATION_REJECTED' } });
  const wanted = new Set(requestIds);
  for (const row of rows) {
    const details = row.details as { requestId?: number; note?: string | null };
    if (details.requestId !== undefined && wanted.has(details.requestId) && details.note) {
      notes.set(details.requestId, details.note);
    }
  }
  return notes;
}

/**
 * True when an assignment is the same duty as the request's: the same person in the same session
 * room. A seat keeps this identity across versions, while its row id changes with every revision.
 */
export function isSameDuty(
  a: { staffId: number; kind: string; sessionRoomId: number | null },
  request: { staffId: number; assignment: { sessionRoomId: number | null } },
): boolean {
  return (
    a.kind === 'PRIMARY' &&
    a.staffId === request.staffId &&
    a.sessionRoomId === request.assignment.sessionRoomId
  );
}

/** The request with this id, or 404. */
export async function requireRequest(db: Db, id: number): Promise<RequestRow> {
  const row = await db.cancellationRequest.findUnique({ where: { id }, include: requestInclude });
  if (!row) throw notFound(`Cancellation request ${id} does not exist`);
  return row;
}

/** 409 when the request was already approved or rejected. */
export function alreadyDecided(status: string): AppError {
  return new AppError(
    409,
    'ALREADY_DECIDED',
    `This request is already ${status.toLowerCase()}. Reload the list.`,
  );
}

/** Refuses a decision on a request that is no longer pending. */
export function assertPending(row: { status: string }): void {
  if (row.status !== 'PENDING') throw alreadyDecided(row.status);
}

/** The latest published version, or null before the first publish. */
export function latestPublished(db: Db) {
  return db.rosterVersion.findFirst({
    where: { status: 'PUBLISHED' },
    orderBy: { versionNo: 'desc' },
  });
}
