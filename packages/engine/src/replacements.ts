// suggestReplacements: eligible staff for a seat that needs a new person (cancellation, standby activation).
import { checkCandidate } from './candidate';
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
    const check = checkCandidate(staff, target, ctx);
    if (!check.ok) continue;

    // Standby rows do not count toward load (BR-09), so the full list gives the same totals.
    const load = staffLoad(staff.id, ctx.assignments, ctx.sessions);
    candidates.push({
      staffId: staff.id,
      code: staff.code,
      isStandby: check.ownStandby !== null,
      hours: load.hours,
      duties: load.duties,
    });
  }
  return candidates.sort((a, b) => Number(b.isStandby) - Number(a.isStandby) || compareLoad(a, b));
}
