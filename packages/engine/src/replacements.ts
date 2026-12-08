// suggestReplacements: eligible staff for a seat that needs a new person (cancellation, standby activation).
import { checkEligibility } from './eligibility';
import { compareLoad, staffLoad } from './load';
import type { Candidate, ReplacementContext, Target } from './types';

/**
 * Lists every staff member who may take the target, except excludeStaffId.
 * Order: standby of the target session first, then fewest hours, fewest duties, staff code.
 */
export function suggestReplacements(
  target: Target,
  excludeStaffId: number | null,
  ctx: ReplacementContext,
): Candidate[] {
  const candidates: Candidate[] = [];
  for (const staff of ctx.staff) {
    if (staff.id === excludeStaffId) continue;
    const ownStandby =
      target.kind === 'PRIMARY'
        ? ctx.assignments.find(
            (a) =>
              a.staffId === staff.id && a.kind === 'STANDBY' && a.sessionId === target.sessionId,
          )
        : undefined;
    // Activation replaces the standby row, so it must not count as an overlap with itself.
    const assignments = ownStandby
      ? ctx.assignments.filter((a) => a !== ownStandby)
      : ctx.assignments;
    if (!checkEligibility(staff, target, { sessions: ctx.sessions, assignments }).ok) continue;

    const load = staffLoad(staff.id, assignments, ctx.sessions);
    candidates.push({
      staffId: staff.id,
      code: staff.code,
      isStandby: ownStandby !== undefined,
      hours: load.hours,
      duties: load.duties,
    });
  }
  return candidates.sort((a, b) => Number(b.isStandby) - Number(a.isStandby) || compareLoad(a, b));
}
