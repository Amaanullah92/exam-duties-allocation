// Types for the cancellation API (staff /me/cancellations and coordinator /cancellations) and
// small display helpers shared by the staff and coordinator screens.
import { ApiError } from './api';
import { localDateAndTime, type MyDuty } from './my-duties';
import { pluralize } from './plural';
import type { Reason } from './reasons';
import { formatDate, formatHours, formatTimeRange } from './time';

export type CancellationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type StaffRef = { id: number; code: string; name: string };

/** The duty a request is about. Room and course are null only for a standby row. */
export type RequestDuty = {
  assignmentId: number;
  versionId: number;
  session: { id: number; date: string; startMin: number; endMin: number };
  room: string | null;
  courseCode: string | null;
  courseTitle: string | null;
};

/** One request as GET /cancellations lists it. `note` is the reject note, if any. */
export type CancellationItem = {
  id: number;
  status: CancellationStatus;
  reason: string;
  createdAt: string;
  staff: StaffRef;
  duty: RequestDuty;
  replacement: StaffRef | null;
  decidedBy: string | null;
  decidedAt: string | null;
  note: string | null;
};

/** One of the caller's own requests, with the duty's id in the current roster (null if gone). */
export type MyCancellation = CancellationItem & { currentAssignmentId: number | null };

/** A staff member who may take the seat; standby of that session first. */
export type Suggestion = { staff: StaffRef; isStandby: boolean; hours: number; duties: number };

/** A staff member who may not take the seat, with the engine's reasons. */
export type Ineligible = { staff: StaffRef; reasons: Reason[] };

/** GET /cancellations/:id. `options` is null once the request is decided. */
export type CancellationDetail = {
  request: CancellationItem;
  options: { inCurrentRoster: boolean; suggestions: Suggestion[]; ineligible: Ineligible[] } | null;
};

/** POST /cancellations/:id/approve. */
export type ApproveResponse = {
  request: CancellationItem;
  version: { id: number; versionNo: number };
  standbyActivated: boolean;
  changedStaffIds: number[];
  warning: { openSeats: number; openStandby: number } | null;
};

const STATUS_LABELS: Record<CancellationStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

/** Readable status. */
export function statusLabel(status: CancellationStatus): string {
  return STATUS_LABELS[status];
}

/** Badge tone for a status. */
export function statusTone(status: CancellationStatus): 'warning' | 'success' | 'danger' {
  if (status === 'PENDING') return 'warning';
  return status === 'APPROVED' ? 'success' : 'danger';
}

/** "SEN-311, Room 101" for the duty's place. */
export function dutyPlaceText(duty: RequestDuty): string {
  if (!duty.room) return 'Standby';
  return duty.courseCode ? `${duty.courseCode}, ${duty.room}` : duty.room;
}

/** "Mon 11 Jan 2027, 09:00–11:00" for the duty's time. */
export function dutyWhenText(duty: RequestDuty): string {
  const { date, startMin, endMin } = duty.session;
  return `${formatDate(date)}, ${formatTimeRange(startMin, endMin)}`;
}

/** What was decided, in one line: who covers, a vacant seat, a rejection, or still waiting. */
export function decisionText(item: CancellationItem): string {
  if (item.status === 'PENDING') return 'Waiting for the coordinator';
  if (item.status === 'REJECTED') return item.note ? `Rejected: ${item.note}` : 'Rejected';
  if (!item.replacement) return 'Approved, seat left vacant';
  return `Approved, ${item.replacement.name} (${item.replacement.code}) covers`;
}

/** "2 duties · 4 h" for a suggestion. */
export function loadText(s: Suggestion): string {
  return `${pluralize(s.duties, 'duty', 'duties')} · ${formatHours(s.hours)}`;
}

/** Pending requests by the id of their duty in the current roster, for the My duties badges. */
export function pendingByAssignment(requests: MyCancellation[]): Map<number, MyCancellation> {
  const result = new Map<number, MyCancellation>();
  for (const r of requests) {
    if (r.status === 'PENDING' && r.currentAssignmentId !== null) {
      result.set(r.currentAssignmentId, r);
    }
  }
  return result;
}

/** Only room duties can be cancelled, and only once at a time. */
export function canRequestCancellation(duty: MyDuty, pending: Map<number, unknown>): boolean {
  return duty.kind === 'PRIMARY' && !pending.has(duty.assignmentId);
}

/** The reasons and the other candidates of a 409 RULE_VIOLATION on approve (V8), or null. */
export function replacementRefusal(
  error: unknown,
): { reasons: Reason[]; suggestions: Suggestion[] } | null {
  if (!(error instanceof ApiError) || error.code !== 'RULE_VIOLATION') return null;
  const details = (error.details ?? {}) as { reasons?: unknown; suggestions?: unknown };
  return {
    reasons: Array.isArray(details.reasons) ? (details.reasons as Reason[]) : [],
    suggestions: Array.isArray(details.suggestions) ? (details.suggestions as Suggestion[]) : [],
  };
}

/** The success line after an approval. */
export function approvedText(result: ApproveResponse): string {
  const who = result.request.replacement;
  const change = !who
    ? 'The seat is left vacant.'
    : result.standbyActivated
      ? `${who.name} was moved from standby to the seat.`
      : `${who.name} now covers the seat.`;
  return `Approved. Roster version ${result.version.versionNo} is published. ${change}`;
}

/** "Wed 16 Dec 2026, 14:05" for a timestamp, in the browser's local time. */
export function timestampText(iso: string): string {
  const { date, time } = localDateAndTime(iso);
  return `${formatDate(date)}, ${time}`;
}
