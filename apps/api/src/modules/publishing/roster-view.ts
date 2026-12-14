// Roster views (FR-10): one version's assignments grouped by staff, by date or by room.
// Pure functions with no database, so the screens and the exports group a roster the same way.
import { indexSessions, staffLoad, type AssignmentInput } from '@exam-duties/engine';
import { compareCodes } from '../allocation/roster-data';
import type {
  AssignmentView,
  SessionRoomView,
  SessionView,
  StaffRef,
} from '../allocation/roster-views';

/** The three ways a roster can be grouped. */
export const ROSTER_VIEWS = ['staff', 'date', 'room'] as const;
export type RosterViewBy = (typeof ROSTER_VIEWS)[number];

type RoomRef = { id: number; name: string };

/** A primary seat: an assignment that has a room. */
type SeatRow = AssignmentView & { sessionRoom: SessionRoomView };

/** One duty of a staff member: a room seat, or a standby slot when `room` is null. */
export type StaffDuty = {
  assignmentId: number;
  kind: AssignmentView['kind'];
  source: AssignmentView['source'];
  session: SessionView;
  room: RoomRef | null;
  courseCode: string | null;
  courseTitle: string | null;
};

/** One person with their duties in time order, duty count and hours (PRIMARY only, BR-09). */
export type StaffGroup = {
  staff: StaffRef;
  dutyCount: number;
  hours: number;
  standbyCount: number;
  duties: StaffDuty[];
};

/** One room in one session with its invigilators. */
export type RoomSeats = {
  sessionRoomId: number;
  room: RoomRef;
  courseCode: string;
  courseTitle: string;
  staff: StaffRef[];
};

/** One session with its rooms and its standby people. */
export type SessionGroup = { session: SessionView; rooms: RoomSeats[]; standby: StaffRef[] };

/** One date with its sessions in start-time order. */
export type DateGroup = { date: string; sessions: SessionGroup[] };

/** One room's sessions in date and time order. */
export type RoomSlot = {
  sessionRoomId: number;
  session: SessionView;
  courseCode: string;
  courseTitle: string;
  staff: StaffRef[];
};
export type RoomGroup = { room: RoomRef; slots: RoomSlot[] };

/** Standby people of one session; standby is not tied to a room, so the room view lists it apart. */
export type StandbySlot = { session: SessionView; staff: StaffRef[] };

export type RosterView =
  | { by: 'staff'; groups: StaffGroup[] }
  | { by: 'date'; groups: DateGroup[] }
  | { by: 'room'; groups: RoomGroup[]; standby: StandbySlot[] };

/** Groups a version's assignments for one view. The same input always gives the same order. */
export function groupRoster(assignments: readonly AssignmentView[], by: RosterViewBy): RosterView {
  if (by === 'staff') return { by, groups: groupByStaff(assignments) };
  if (by === 'date') return { by, groups: groupByDate(assignments) };
  return { by, groups: groupByRoom(assignments), standby: standbySlots(assignments) };
}

/** Each person who has a row, by staff code, with duties in time order and their load. */
export function groupByStaff(assignments: readonly AssignmentView[]): StaffGroup[] {
  const inputs = assignments.map(toInput);
  const sessions = indexSessions(assignments.map((a) => ({ ...a.session, standbyCount: 0 })));
  const people = groupBy(sortBySession(assignments), (a) => a.staff.id);

  return [...people.values()]
    .map((own) => {
      // Count and hours come from the engine, so "standby does not count" lives in one place.
      const load = staffLoad(own[0].staff.id, inputs, sessions);
      return {
        staff: own[0].staff,
        dutyCount: load.duties,
        hours: load.hours,
        standbyCount: own.filter((a) => a.kind === 'STANDBY').length,
        duties: own.map(toDuty),
      };
    })
    .sort((a, b) => compareCodes(a.staff.code, b.staff.code) || a.staff.id - b.staff.id);
}

/** Dates in order; each with its sessions by start time, rooms by name, then standby. */
export function groupByDate(assignments: readonly AssignmentView[]): DateGroup[] {
  const dates = groupBy(sortBySession(assignments), (a) => a.session.date);
  return [...dates.entries()].map(([date, onDate]) => ({
    date,
    sessions: [...groupBy(onDate, (a) => a.session.id).values()].map((inSession) => ({
      session: inSession[0].session,
      rooms: roomSeats(inSession),
      standby: staffOf(inSession.filter((a) => a.sessionRoom === null)),
    })),
  }));
}

/** Rooms by name; each with the sessions it is used in, in date and time order. */
export function groupByRoom(assignments: readonly AssignmentView[]): RoomGroup[] {
  const seats = sortBySession(assignments).filter(isSeat);
  const rooms = groupBy(seats, (a) => a.sessionRoom.room.id);
  return [...rooms.values()]
    .map((inRoom) => ({
      room: inRoom[0].sessionRoom.room,
      slots: [...groupBy(inRoom, (a) => a.sessionRoom.id).values()].map((slot) => ({
        sessionRoomId: slot[0].sessionRoom.id,
        session: slot[0].session,
        courseCode: slot[0].sessionRoom.courseCode,
        courseTitle: slot[0].sessionRoom.courseTitle,
        staff: staffOf(slot),
      })),
    }))
    .sort((a, b) => compareCodes(a.room.name, b.room.name) || a.room.id - b.room.id);
}

/** Standby people per session, in session order. */
export function standbySlots(assignments: readonly AssignmentView[]): StandbySlot[] {
  const standby = sortBySession(assignments).filter((a) => a.sessionRoom === null);
  return [...groupBy(standby, (a) => a.session.id).values()].map((inSession) => ({
    session: inSession[0].session,
    staff: staffOf(inSession),
  }));
}

/** The rooms of one session, by room name, each with its invigilators. */
function roomSeats(inSession: AssignmentView[]): RoomSeats[] {
  const seats = inSession.filter(isSeat);
  return [...groupBy(seats, (a) => a.sessionRoom.id).values()]
    .map((inRoom) => {
      const sr = inRoom[0].sessionRoom;
      return {
        sessionRoomId: sr.id,
        room: sr.room,
        courseCode: sr.courseCode,
        courseTitle: sr.courseTitle,
        staff: staffOf(inRoom),
      };
    })
    .sort((a, b) => compareCodes(a.room.name, b.room.name) || a.sessionRoomId - b.sessionRoomId);
}

function isSeat(a: AssignmentView): a is SeatRow {
  return a.sessionRoom !== null;
}

/** Session order used everywhere: date, start, end, session id, then assignment id. */
function sortBySession(assignments: readonly AssignmentView[]): AssignmentView[] {
  return [...assignments].sort(
    (a, b) =>
      compareCodes(a.session.date, b.session.date) ||
      a.session.startMin - b.session.startMin ||
      a.session.endMin - b.session.endMin ||
      a.session.id - b.session.id ||
      a.id - b.id,
  );
}

/** The staff of some rows, by staff code. */
function staffOf(rows: AssignmentView[]): StaffRef[] {
  return rows.map((a) => a.staff).sort((a, b) => compareCodes(a.code, b.code) || a.id - b.id);
}

/** Groups items by a key; a Map keeps the order in which keys first appear. */
function groupBy<T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

function toInput(a: AssignmentView): AssignmentInput {
  return {
    staffId: a.staff.id,
    sessionId: a.session.id,
    sessionRoomId: a.sessionRoom?.id ?? null,
    kind: a.kind,
  };
}

function toDuty(a: AssignmentView): StaffDuty {
  return {
    assignmentId: a.id,
    kind: a.kind,
    source: a.source,
    session: a.session,
    room: a.sessionRoom?.room ?? null,
    courseCode: a.sessionRoom?.courseCode ?? null,
    courseTitle: a.sessionRoom?.courseTitle ?? null,
  };
}
