// Plain-word text for the engine's ineligibility reasons, and reading them out of a 409 response.
import { ApiError } from './api';

/** The reason codes the engine reports, in its own order. */
export type ReasonCode = 'INACTIVE' | 'UNAVAILABLE' | 'OVERLAP' | 'MAX_TOTAL' | 'MAX_PER_DAY';

/** One reason why a staff member cannot take a duty, as the API sends it. */
export type Reason = { code: ReasonCode; message: string };

/** Short readable name for each reason code. */
export const REASON_LABELS: Record<ReasonCode, string> = {
  INACTIVE: 'Inactive',
  UNAVAILABLE: 'Unavailable',
  OVERLAP: 'Time clash',
  MAX_TOTAL: 'Total duty limit reached',
  MAX_PER_DAY: 'Daily duty limit reached',
};

/** The readable name of a reason code; an unknown code is shown as it is. */
export function reasonLabel(code: string): string {
  return REASON_LABELS[code as ReasonCode] ?? code;
}

/** One reason as a sentence, e.g. "Time clash: T-002 already has a duty 2027-01-11 09:00-11:00". */
export function reasonText(reason: Reason): string {
  return `${reasonLabel(reason.code)}: ${reason.message}`;
}

/** The reasons of a 409 RULE_VIOLATION error, or [] for any other error. */
export function violationReasons(error: unknown): Reason[] {
  if (!(error instanceof ApiError) || error.code !== 'RULE_VIOLATION') return [];
  const reasons = (error.details as { reasons?: unknown } | undefined)?.reasons;
  return Array.isArray(reasons) ? (reasons as Reason[]) : [];
}
