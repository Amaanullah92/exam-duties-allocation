// My duties: one staff member's assignments in the current roster (the latest published version),
// read from its frozen snapshot, with their duty count and hours.
import { indexSessions, staffLoad, type AssignmentKind } from '@exam-duties/engine';
import { prisma } from '../../core/prisma';
import type { AssignmentView } from '../allocation/roster-views';
import { readSnapshot } from '../publishing/snapshot';

/** One duty as the staff portal shows it. Room and course are null for standby. */
export type MyDuty = {
  assignmentId: number;
  kind: AssignmentKind;
  source: string;
  date: string;
  startMin: number;
  endMin: number;
  room: string | null;
  courseCode: string | null;
  courseTitle: string | null;
};

/** Primary duties and their hours (standby not counted, BR-09), plus the number of standby slots. */
export type MyTotals = { duties: number; hours: number; standby: number };

/** The GET /me/duties answer. `version` is null when nothing is published yet. */
export type MyDuties = {
  version: { id: number; versionNo: number; publishedAt: Date | null } | null;
  duties: MyDuty[];
  totals: MyTotals;
  message: string | null;
};

const NOTHING_PUBLISHED = 'No roster has been published yet.';

/** The caller's duties in the latest published version, sorted by date and time. */
export async function getMyDuties(staffId: number): Promise<MyDuties> {
  const latest = await prisma.rosterVersion.findFirst({
    where: { status: 'PUBLISHED' },
    orderBy: { versionNo: 'desc' },
  });
  const snapshot = latest ? readSnapshot(latest.snapshot) : null;
  if (!latest || !snapshot) {
    return { version: null, duties: [], totals: emptyTotals(), message: NOTHING_PUBLISHED };
  }

  // Published versions are read from the snapshot, never from the live assignment rows.
  const own = snapshot.assignments.filter((a) => a.staff.id === staffId);
  const duties = own.map(toMyDuty).sort(byDateThenTime);
  return {
    version: { id: latest.id, versionNo: latest.versionNo, publishedAt: latest.publishedAt },
    duties,
    totals: totalsFor(staffId, own),
    message:
      duties.length === 0 ? `You have no duties in roster version ${latest.versionNo}.` : null,
  };
}

function emptyTotals(): MyTotals {
  return { duties: 0, hours: 0, standby: 0 };
}

function toMyDuty(a: AssignmentView): MyDuty {
  return {
    assignmentId: a.id,
    kind: a.kind,
    source: a.source,
    date: a.session.date,
    startMin: a.session.startMin,
    endMin: a.session.endMin,
    room: a.sessionRoom?.room.name ?? null,
    courseCode: a.sessionRoom?.courseCode ?? null,
    courseTitle: a.sessionRoom?.courseTitle ?? null,
  };
}

/** Earlier date first, then earlier start, then the primary seat before standby. */
function byDateThenTime(a: MyDuty, b: MyDuty): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.startMin !== b.startMin) return a.startMin - b.startMin;
  return a.kind === b.kind ? 0 : a.kind === 'PRIMARY' ? -1 : 1;
}

/** Counts with the engine's staffLoad, so "standby does not count" lives in one place. */
function totalsFor(staffId: number, own: AssignmentView[]): MyTotals {
  const sessions = indexSessions(own.map((a) => ({ ...a.session, standbyCount: 0 })));
  const load = staffLoad(
    staffId,
    own.map((a) => ({
      staffId,
      sessionId: a.session.id,
      sessionRoomId: a.sessionRoom?.id ?? null,
      kind: a.kind,
    })),
    sessions,
  );
  const standby = own.filter((a) => a.kind === 'STANDBY').length;
  return { duties: load.duties, hours: load.hours, standby };
}
