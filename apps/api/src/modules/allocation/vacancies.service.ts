// Open seats and standby positions of a roster version, and who could fill a given slot.
// Eligibility comes from the engine (suggestReplacements, checkCandidate); nothing is decided here.
import {
  checkCandidate,
  suggestReplacements,
  type AssignmentInput,
  type StaffReasons,
  type Target,
} from '@exam-duties/engine';
import { badRequest } from '../../core/errors';
import { prisma } from '../../core/prisma';
import type { CandidatesQuery } from './allocation.schemas';
import { requireDraft } from './draft';
import {
  activeStaff,
  assignmentsWithout,
  compareSessions,
  loadRosterData,
  type Db,
  type RosterData,
} from './roster-data';
import {
  countReasons,
  describeCandidates,
  describeReasons,
  sessionRoomView,
  sessionView,
  type CandidateView,
} from './roster-views';

/** Who can take a slot: eligible staff in suggestion order, and everyone else with reasons. */
type SlotOptions = { eligible: CandidateView[]; ineligible: StaffReasons[] };

/**
 * Ranks active staff for a target. `eligible` is suggestReplacements' order (standby of the
 * session first, then least loaded). `ineligible` holds every other active person's reasons.
 */
function slotOptions(
  data: RosterData,
  target: Target,
  assignments: AssignmentInput[],
  excludeStaffId: number | null,
): SlotOptions {
  const staff = activeStaff(data);
  const ctx = { staff, sessions: data.sessionIndex, assignments };
  const candidates = suggestReplacements(target, excludeStaffId, ctx);
  const eligibleIds = new Set(candidates.map((c) => c.staffId));
  const ineligible = staff
    .filter((s) => s.id !== excludeStaffId && !eligibleIds.has(s.id))
    .map((s) => ({ staffId: s.id, reasons: checkCandidate(s, target, ctx).reasons }));
  return { eligible: describeCandidates(data, candidates), ineligible };
}

/** Candidates for an open slot; reasons per staff member only when nobody can take it. */
function vacancyOptions(data: RosterData, target: Target) {
  const { eligible, ineligible } = slotOptions(data, target, data.assignments, null);
  if (eligible.length > 0) return { candidates: eligible };
  return {
    candidates: eligible,
    reasonsByStaff: describeReasons(data, ineligible),
    reasonCounts: countReasons(ineligible),
  };
}

/** Numbers from first to last, e.g. open seats 2 and 3 of a room that needs 3. */
function range(first: number, last: number): number[] {
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i);
}

/**
 * Every open primary seat and standby position of a version, with candidates.
 * Takes any version id so the published roster views can reuse it.
 */
export async function listVacancies(versionId: number, db: Db = prisma) {
  const data = await loadRosterData(db, versionId);
  const sessionsInOrder = [...data.sessionById.values()].sort(compareSessions);

  const seats = [];
  for (const session of sessionsInOrder) {
    const rooms = data.sessionRooms
      .filter((r) => r.sessionId === session.id)
      .sort((a, b) => a.id - b.id);
    for (const room of rooms) {
      const filled = data.assignments.filter(
        (a) => a.kind === 'PRIMARY' && a.sessionRoomId === room.id,
      ).length;
      if (filled >= room.required) continue;
      const target: Target = { sessionId: session.id, sessionRoomId: room.id, kind: 'PRIMARY' };
      seats.push({
        session: sessionView(data, session.id),
        sessionRoom: sessionRoomView(data, room.id),
        required: room.required,
        filled,
        openSeatNos: range(filled + 1, room.required),
        ...vacancyOptions(data, target),
      });
    }
  }

  const standby = [];
  for (const session of sessionsInOrder) {
    const filled = data.assignments.filter(
      (a) => a.kind === 'STANDBY' && a.sessionId === session.id,
    ).length;
    if (filled >= session.standbyCount) continue;
    const target: Target = { sessionId: session.id, sessionRoomId: null, kind: 'STANDBY' };
    standby.push({
      session: sessionView(data, session.id),
      standbyCount: session.standbyCount,
      filled,
      openPositionNos: range(filled + 1, session.standbyCount),
      ...vacancyOptions(data, target),
    });
  }
  return { versionId, seats, standby };
}

/** Vacancies of the current draft (409 NO_DRAFT if there is none). */
export async function listDraftVacancies() {
  const draft = await requireDraft(prisma);
  return listVacancies(draft.id);
}

/**
 * Eligible and ineligible staff for one slot of the draft. When an assignment is being
 * replaced, its row is left out of the context and its person out of the lists.
 */
export async function listCandidates(query: CandidatesQuery) {
  const draft = await requireDraft(prisma);
  const data = await loadRosterData(prisma, draft.id);
  const target = resolveQueryTarget(data, query);

  let assignments = data.assignments;
  let excludeStaffId: number | null = null;
  if (query.replacingAssignmentId !== undefined) {
    const replaced = data.assignmentRows.find((r) => r.id === query.replacingAssignmentId);
    if (!replaced || !sameSlot(replaced, target)) {
      throw badRequest(
        `Assignment ${query.replacingAssignmentId} is not in this slot of the draft`,
      );
    }
    assignments = assignmentsWithout(data, replaced.id);
    excludeStaffId = replaced.staffId;
  }

  const { eligible, ineligible } = slotOptions(data, target, assignments, excludeStaffId);
  return { target, eligible, ineligible: describeReasons(data, ineligible) };
}

/** Turns the query into an engine target; unknown session or session room ids give 400. */
function resolveQueryTarget(data: RosterData, query: CandidatesQuery): Target {
  if (query.kind === 'PRIMARY') {
    const room = data.sessionRoomById.get(query.sessionRoomId);
    if (!room) throw badRequest(`Session room ${query.sessionRoomId} does not exist`);
    return { sessionId: room.sessionId, sessionRoomId: room.id, kind: 'PRIMARY' };
  }
  if (!data.sessionById.has(query.sessionId)) {
    throw badRequest(`Session ${query.sessionId} does not exist`);
  }
  return { sessionId: query.sessionId, sessionRoomId: null, kind: 'STANDBY' };
}

function sameSlot(row: AssignmentInput, target: Target): boolean {
  return (
    row.kind === target.kind &&
    row.sessionId === target.sessionId &&
    row.sessionRoomId === target.sessionRoomId
  );
}
