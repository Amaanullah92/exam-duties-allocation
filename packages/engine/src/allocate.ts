// Greedy allocation (PRD 7.3): fill primary seats, then standby, never breaking a rule.
import { checkEligibility } from './eligibility';
import {
  compareLoad,
  compareText,
  getSession,
  groupByStaff,
  indexSessions,
  staffLoad,
} from './load';
import {
  REASON_CODES,
  type AllocationInput,
  type AllocationResult,
  type AssignmentInput,
  type ReasonCounts,
  type SessionIndex,
  type SessionInput,
  type SessionRoomInput,
  type StaffInput,
  type StaffReasons,
  type StandbyShortfall,
  type Target,
  type Vacancy,
} from './types';

type Pick = { chosen: StaffInput | null; rejected: StaffReasons[] };

/**
 * Assigns staff to every open seat and standby position.
 * Existing assignments are kept and respected; only new assignments are returned.
 * Seats nobody can take become vacancies; standby positions become shortfalls.
 */
export function allocate(input: AllocationInput): AllocationResult {
  const sessions = indexSessions(input.sessions);
  const staff = input.staff.filter((s) => s.active).sort((a, b) => compareText(a.code, b.code));
  const byStaff = groupByStaff(input.existing);
  const added: AssignmentInput[] = [];

  // Add a new assignment to the working set right away, so later checks see it.
  const assign = (staffId: number, target: Target): void => {
    const assignment: AssignmentInput = { staffId, ...target };
    added.push(assignment);
    byStaff.set(staffId, [...(byStaff.get(staffId) ?? []), assignment]);
  };

  const vacancies: Vacancy[] = [];
  const filledSeats = countBy(input.existing, 'PRIMARY', (a) => a.sessionRoomId);
  for (const room of sortRooms(input.sessionRooms, sessions)) {
    const target: Target = { sessionId: room.sessionId, sessionRoomId: room.id, kind: 'PRIMARY' };
    for (let seatNo = (filledSeats.get(room.id) ?? 0) + 1; seatNo <= room.required; seatNo++) {
      const pick = pickCandidate(staff, target, sessions, byStaff);
      if (pick.chosen) {
        assign(pick.chosen.id, target);
      } else {
        vacancies.push({ sessionRoomId: room.id, seatNo, ...summarise(pick.rejected) });
      }
    }
  }

  const standbyShortfalls: StandbyShortfall[] = [];
  const filledStandby = countBy(input.existing, 'STANDBY', (a) => a.sessionId);
  for (const session of sortSessions(input.sessions)) {
    const target: Target = { sessionId: session.id, sessionRoomId: null, kind: 'STANDBY' };
    for (
      let positionNo = (filledStandby.get(session.id) ?? 0) + 1;
      positionNo <= session.standbyCount;
      positionNo++
    ) {
      const pick = pickCandidate(staff, target, sessions, byStaff);
      if (pick.chosen) {
        assign(pick.chosen.id, target);
      } else {
        standbyShortfalls.push({ sessionId: session.id, positionNo, ...summarise(pick.rejected) });
      }
    }
  }

  return { assignments: added, vacancies, standbyShortfalls };
}

/**
 * Checks every staff member for one target and picks the least loaded eligible one.
 * Also returns why each rejected staff member failed, for the vacancy report.
 */
function pickCandidate(
  staff: readonly StaffInput[],
  target: Target,
  sessions: SessionIndex,
  byStaff: ReadonlyMap<number, AssignmentInput[]>,
): Pick {
  const eligible: { staff: StaffInput; hours: number; duties: number; code: string }[] = [];
  const rejected: StaffReasons[] = [];
  for (const s of staff) {
    // Rules only look at the staff member's own duties, so passing just theirs keeps checks fast.
    const own = byStaff.get(s.id) ?? [];
    const result = checkEligibility(s, target, { sessions, assignments: own });
    if (result.ok) {
      const load = staffLoad(s.id, own, sessions);
      eligible.push({ staff: s, hours: load.hours, duties: load.duties, code: s.code });
    } else {
      rejected.push({ staffId: s.id, reasons: result.reasons });
    }
  }
  eligible.sort(compareLoad);
  return { chosen: eligible[0]?.staff ?? null, rejected };
}

/** Builds the reason list and per-code staff counts for a vacancy or shortfall. */
function summarise(rejected: StaffReasons[]): {
  reasonsByStaff: StaffReasons[];
  reasonCounts: ReasonCounts;
} {
  const reasonCounts = Object.fromEntries(REASON_CODES.map((c) => [c, 0])) as ReasonCounts;
  for (const { reasons } of rejected) {
    for (const reason of reasons) reasonCounts[reason.code] += 1;
  }
  return { reasonsByStaff: rejected, reasonCounts };
}

/** Counts existing assignments of one kind, grouped by the given key. */
function countBy(
  assignments: readonly AssignmentInput[],
  kind: AssignmentInput['kind'],
  keyOf: (a: AssignmentInput) => number | null,
): Map<number | null, number> {
  const counts = new Map<number | null, number>();
  for (const a of assignments) {
    if (a.kind !== kind) continue;
    const key = keyOf(a);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Session order used everywhere: date, then start time, then id. */
function compareSessions(a: SessionInput, b: SessionInput): number {
  return compareText(a.date, b.date) || a.startMin - b.startMin || a.id - b.id;
}

function sortSessions(sessions: readonly SessionInput[]): SessionInput[] {
  return [...sessions].sort(compareSessions);
}

/** Session rooms in session order, then by session room id. */
function sortRooms(rooms: readonly SessionRoomInput[], sessions: SessionIndex): SessionRoomInput[] {
  return [...rooms].sort(
    (a, b) =>
      compareSessions(getSession(sessions, a.sessionId), getSession(sessions, b.sessionId)) ||
      a.id - b.id,
  );
}
