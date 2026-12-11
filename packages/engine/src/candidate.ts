// checkCandidate: checkEligibility plus the one standby exception, used by every caller that
// picks a person for a slot (suggestions, manual add and replace).
import { checkEligibility } from './eligibility';
import type {
  AssignmentInput,
  EligibilityContext,
  EligibilityResult,
  StaffInput,
  Target,
} from './types';

/** checkEligibility's result plus the standby row that taking the target would replace. */
export type CandidateResult = EligibilityResult & { ownStandby: AssignmentInput | null };

/**
 * Checks one staff member for a target. For a PRIMARY target, their own STANDBY row in that
 * session is left out, because taking the seat replaces it. That row is returned so the
 * caller can remove it when saving. All rules still come from checkEligibility.
 */
export function checkCandidate(
  staff: StaffInput,
  target: Target,
  ctx: EligibilityContext,
): CandidateResult {
  const ownStandby =
    target.kind === 'PRIMARY'
      ? (ctx.assignments.find(
          (a) => a.staffId === staff.id && a.kind === 'STANDBY' && a.sessionId === target.sessionId,
        ) ?? null)
      : null;
  // Otherwise the standby row would count as an overlap with the seat it is moving to.
  const assignments = ownStandby
    ? ctx.assignments.filter((a) => a !== ownStandby)
    : ctx.assignments;
  const result = checkEligibility(staff, target, { sessions: ctx.sessions, assignments });
  return { ...result, ownStandby };
}
