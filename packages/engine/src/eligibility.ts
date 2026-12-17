// checkEligibility: the one place every staffing rule is checked (BR-01 to BR-04, BR-09, BR-13, BR-14).
import { getSession, staffLoad } from './load';
import { formatRange, overlaps } from './time';
import type {
  AssignmentInput,
  EligibilityContext,
  EligibilityResult,
  Reason,
  SessionIndex,
  SessionInput,
  StaffInput,
  Target,
} from './types';

/**
 * Decides whether a staff member may take the target seat or standby slot.
 * Returns every failing reason, not only the first.
 * ctx.assignments must not contain the assignment being replaced (manual replace, standby activation).
 */
export function checkEligibility(
  staff: StaffInput,
  target: Target,
  ctx: EligibilityContext,
): EligibilityResult {
  const session = getSession(ctx.sessions, target.sessionId);
  const own = ctx.assignments.filter((a) => a.staffId === staff.id);

  const reasons: Reason[] = [];
  if (!staff.active) {
    reasons.push({ code: 'INACTIVE', message: `${staff.code} is inactive` });
  }
  pushIfPresent(reasons, unavailableReason(staff, session));
  pushIfPresent(reasons, overlapReason(staff, session, own, ctx.sessions));
  // Standby does not count toward limits until it is activated (BR-09).
  if (target.kind === 'PRIMARY') {
    reasons.push(...limitReasons(staff, session, own, ctx.sessions));
  }
  return { ok: reasons.length === 0, reasons };
}

function pushIfPresent(reasons: Reason[], reason: Reason | null): void {
  if (reason) reasons.push(reason);
}

/** BR-02: any unavailability that touches the session time blocks it. */
function unavailableReason(staff: StaffInput, session: SessionInput): Reason | null {
  const blocked = staff.unavailability.find((range) => overlaps(range, session));
  if (!blocked) return null;
  return { code: 'UNAVAILABLE', message: `${staff.code} is unavailable ${formatRange(blocked)}` };
}

/** BR-01 and BR-14: any own PRIMARY or STANDBY duty whose session overlaps this one. */
function overlapReason(
  staff: StaffInput,
  session: SessionInput,
  own: readonly AssignmentInput[],
  sessions: SessionIndex,
): Reason | null {
  // The same session overlaps itself, so this also catches a second seat in one session.
  const clash = own.find((a) => overlaps(getSession(sessions, a.sessionId), session));
  if (!clash) return null;
  const clashSession = getSession(sessions, clash.sessionId);
  const kind = clash.kind === 'PRIMARY' ? 'a duty' : 'standby';
  return {
    code: 'OVERLAP',
    message: `${staff.code} already has ${kind} ${formatRange(clashSession)}`,
  };
}

/** "1 duty", "2 duties": the noun agrees with the limit, so "1 of 1 duty" and "2 of 2 duties". */
function dutyWord(limit: number): string {
  return limit === 1 ? 'duty' : 'duties';
}

/** BR-03 and BR-04: one more PRIMARY duty must stay within maxDuties and maxPerDay. */
function limitReasons(
  staff: StaffInput,
  session: SessionInput,
  own: readonly AssignmentInput[],
  sessions: SessionIndex,
): Reason[] {
  const load = staffLoad(staff.id, own, sessions);
  const reasons: Reason[] = [];
  if (load.duties >= staff.maxDuties) {
    reasons.push({
      code: 'MAX_TOTAL',
      message: `${staff.code} already has ${load.duties} of ${staff.maxDuties} ${dutyWord(staff.maxDuties)}`,
    });
  }
  const today = load.perDay[session.date] ?? 0;
  if (today >= staff.maxPerDay) {
    reasons.push({
      code: 'MAX_PER_DAY',
      message: `${staff.code} already has ${today} of ${staff.maxPerDay} ${dutyWord(staff.maxPerDay)} on ${session.date}`,
    });
  }
  return reasons;
}
