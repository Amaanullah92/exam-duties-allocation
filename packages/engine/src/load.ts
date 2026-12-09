// Workload helpers: session lookup, per-staff duty counts and the "least loaded first" order.
import type { AssignmentInput, SessionIndex, SessionInput, StaffLoad } from './types';

/** Builds an id -> session lookup so rules can find a session's time quickly. */
export function indexSessions(sessions: readonly SessionInput[]): SessionIndex {
  return new Map(sessions.map((s) => [s.id, s]));
}

/** Finds a session by id. An unknown id is a caller bug, not a rule failure, so it throws. */
export function getSession(sessions: SessionIndex, sessionId: number): SessionInput {
  const session = sessions.get(sessionId);
  if (!session) throw new Error(`Unknown session ${sessionId}`);
  return session;
}

/** Groups assignments by staff id, keeping their original order. */
export function groupByStaff(
  assignments: readonly AssignmentInput[],
): Map<number, AssignmentInput[]> {
  const groups = new Map<number, AssignmentInput[]>();
  for (const a of assignments) {
    const list = groups.get(a.staffId) ?? [];
    list.push(a);
    groups.set(a.staffId, list);
  }
  return groups;
}

/**
 * Counts one staff member's PRIMARY duties: total, hours, and duties per date.
 * Standby is not counted until activated (BR-09).
 */
export function staffLoad(
  staffId: number,
  assignments: readonly AssignmentInput[],
  sessions: SessionIndex,
): StaffLoad {
  let duties = 0;
  let minutes = 0;
  const perDay: Record<string, number> = {};
  for (const a of assignments) {
    if (a.staffId !== staffId || a.kind !== 'PRIMARY') continue;
    const session = getSession(sessions, a.sessionId);
    duties += 1;
    minutes += session.endMin - session.startMin;
    perDay[session.date] = (perDay[session.date] ?? 0) + 1;
  }
  // Sum whole minutes first and divide once, so equal workloads give exactly equal hours.
  return { duties, hours: minutes / 60, perDay };
}

/** Compares two strings by character code, so the order does not depend on the machine locale. */
export function compareText(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Sort order for candidates: fewest hours, then fewest duties, then staff code. */
export function compareLoad(
  a: { hours: number; duties: number; code: string },
  b: { hours: number; duties: number; code: string },
): number {
  return a.hours - b.hours || a.duties - b.duties || compareText(a.code, b.code);
}
