// Turns engine results and assignment rows into the JSON the coordinator screens show:
// names, rooms, courses and times instead of bare ids.
import {
  REASON_CODES,
  type Candidate,
  type Reason,
  type ReasonCounts,
  type StaffReasons,
} from '@exam-duties/engine';
import type { Assignment, AssignmentKind, AssignmentSource } from '../../generated/prisma/client';
import type { RosterData } from './roster-data';

export type StaffRef = { id: number; code: string; name: string };
export type SessionView = { id: number; date: string; startMin: number; endMin: number };
export type SessionRoomView = {
  id: number;
  room: { id: number; name: string };
  courseCode: string;
  courseTitle: string;
};

/** One assignment as the draft screen shows it. */
export type AssignmentView = {
  id: number;
  kind: AssignmentKind;
  source: AssignmentSource;
  staff: StaffRef;
  session: SessionView;
  sessionRoom: SessionRoomView | null;
};

export type StaffReasonsView = { staff: StaffRef; reasons: Reason[] };
export type CandidateView = Omit<Candidate, 'staffId' | 'code'> & { staff: StaffRef };

/** Code and name of a staff member. */
export function staffRef(data: RosterData, staffId: number): StaffRef {
  const row = data.staffById.get(staffId);
  // Foreign keys guarantee the row exists; the fallback only keeps the type simple.
  return { id: staffId, code: row?.code ?? '', name: row?.name ?? '' };
}

/** Date and times of a session. */
export function sessionView(data: RosterData, sessionId: number): SessionView {
  const s = data.sessionById.get(sessionId);
  return { id: sessionId, date: s?.date ?? '', startMin: s?.startMin ?? 0, endMin: s?.endMin ?? 0 };
}

/** Room and course of a session room. */
export function sessionRoomView(data: RosterData, sessionRoomId: number): SessionRoomView {
  const r = data.sessionRoomById.get(sessionRoomId);
  return {
    id: sessionRoomId,
    room: { id: r?.room.id ?? 0, name: r?.room.name ?? '' },
    courseCode: r?.courseCode ?? '',
    courseTitle: r?.courseTitle ?? '',
  };
}

/** An assignment row with its staff, session, room and course filled in. */
export function describeAssignment(data: RosterData, row: Assignment): AssignmentView {
  return {
    id: row.id,
    kind: row.kind,
    source: row.source,
    staff: staffRef(data, row.staffId),
    session: sessionView(data, row.sessionId),
    sessionRoom: row.sessionRoomId === null ? null : sessionRoomView(data, row.sessionRoomId),
  };
}

/** Engine suggestions with staff names. */
export function describeCandidates(data: RosterData, candidates: Candidate[]): CandidateView[] {
  return candidates.map(({ staffId, isStandby, hours, duties }) => ({
    staff: staffRef(data, staffId),
    isStandby,
    hours,
    duties,
  }));
}

/** Engine reasons per staff member, with staff names. */
export function describeReasons(data: RosterData, list: StaffReasons[]): StaffReasonsView[] {
  return list.map(({ staffId, reasons }) => ({ staff: staffRef(data, staffId), reasons }));
}

/** Counts staff per reason code; every code is listed so the screen can show a fixed table. */
export function countReasons(list: StaffReasons[]): ReasonCounts {
  const counts = Object.fromEntries(REASON_CODES.map((c) => [c, 0])) as ReasonCounts;
  for (const { reasons } of list) {
    for (const reason of reasons) counts[reason.code] += 1;
  }
  return counts;
}
