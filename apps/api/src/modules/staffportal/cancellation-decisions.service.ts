// The coordinator's decision on a cancellation request (FR-14, PRD 9). Approve is a quick
// revision: a new published version without the cancelled duty and, if chosen, with a checked
// replacement (standby activation when they were standby in that session). Reject changes no roster.
import {
  checkCandidate,
  suggestReplacements,
  type Reason,
  type StaffInput,
  type Target,
} from '@exam-duties/engine';
import type { AssignmentSource } from '../../generated/prisma/client';
import { AppError, badRequest } from '../../core/errors';
import { prisma } from '../../core/prisma';
import { notifyStaff } from '../../core/socket';
import { findDraft } from '../allocation/draft';
import {
  activeStaff,
  assignmentsWithout,
  findStaffInput,
  loadRosterData,
  rowOf,
  targetOf,
  toAssignmentInput,
  type Db,
  type RosterData,
} from '../allocation/roster-data';
import { describeCandidates } from '../allocation/roster-views';
import { quickRevision, type QuickDraft } from '../publishing/quick-revision';
import {
  alreadyDecided,
  assertPending,
  dutyText,
  isSameDuty,
  latestPublished,
  requireRequest,
  toCancellationView,
  type RequestRow,
} from './cancellation-views';

/** What the approval changed inside the new version. */
type ApprovalChange = {
  replacementStaffId: number | null;
  standbyActivated: boolean;
};

/**
 * Approves a pending request. 409 DRAFT_OPEN while a draft exists, 409 DUTY_GONE when the duty is
 * no longer in the current roster, 409 RULE_VIOLATION with the engine's reasons when the chosen
 * replacement may not take the seat (V8). On success both staff are told in real time.
 */
export async function approveCancellation(
  id: number,
  replacementStaffId: number | null,
  userId: number,
) {
  const request = await requireRequest(prisma, id);
  assertPending(request);
  if (replacementStaffId === request.staffId) {
    throw badRequest('The replacement must be someone other than the person cancelling.');
  }
  // Checked first for a clear message; quickRevision refuses a draft that appears in between.
  if (await findDraft(prisma)) throw draftOpen();

  const result = await quickRevision(userId, (tx, draft) =>
    applyApproval(tx, draft, request, replacementStaffId, userId),
  );

  // quickRevision has committed, so nobody is told about a version that was rolled back.
  const versionNo = result.version.versionNo;
  notifyStaff([request.staffId], {
    versionNo,
    message: `Your cancellation was approved. Roster version ${versionNo} is published.`,
  });
  const others = result.changedStaffIds.filter((staffId) => staffId !== request.staffId);
  notifyStaff(others, {
    versionNo,
    message: `Roster version ${versionNo} is published. You have been given a new duty.`,
  });

  const updated = await requireRequest(prisma, id);
  return {
    request: toCancellationView(updated),
    version: result.version,
    standbyActivated: result.change.standbyActivated,
    changedStaffIds: result.changedStaffIds,
    warning: result.warning,
  };
}

/** The change inside the new draft: remove the cancelled seat, add the checked replacement. */
async function applyApproval(
  tx: Db,
  draft: QuickDraft,
  request: RequestRow,
  replacementStaffId: number | null,
  userId: number,
): Promise<ApprovalChange> {
  const data = await loadRosterData(tx, draft.id);
  const seat = data.assignmentRows.find((a) => isSameDuty(a, request));
  if (!seat) {
    throw new AppError(
      409,
      'DUTY_GONE',
      'This duty is no longer in the current roster, so there is nothing to cancel. Reject the request instead.',
    );
  }
  const target = targetOf(toAssignmentInput(seat));
  const others = assignmentsWithout(data, seat.id);

  let source: AssignmentSource | null = null;
  let standbyRowId: number | null = null;
  if (replacementStaffId !== null) {
    const staff = findStaffInput(data, replacementStaffId);
    if (!staff) throw badRequest(`Staff member ${replacementStaffId} does not exist`);
    // The one engine check used everywhere (BR-08). It also finds their standby row (BR-09).
    const check = checkCandidate(staff, target, {
      sessions: data.sessionIndex,
      assignments: others,
    });
    if (!check.ok) {
      throw replacementRefused(data, staff, check.reasons, target, others, request.staffId);
    }
    if (check.ownStandby) standbyRowId = rowOf(data, check.ownStandby).id;
    source = standbyRowId === null ? 'CANCELLATION_REPLACEMENT' : 'STANDBY_ACTIVATION';
  }

  await tx.assignment.delete({ where: { id: seat.id } });
  // Deleted before the new seat is added: one person has one row per session in a version.
  if (standbyRowId !== null) await tx.assignment.delete({ where: { id: standbyRowId } });
  if (replacementStaffId !== null && source !== null) {
    await tx.assignment.create({
      data: { versionId: draft.id, staffId: replacementStaffId, ...target, source },
    });
  }

  // Only a request that is still pending is decided, even if two approvals run at once.
  const decided = await tx.cancellationRequest.updateMany({
    where: { id: request.id, status: 'PENDING' },
    data: { status: 'APPROVED', decidedById: userId, decidedAt: new Date(), replacementStaffId },
  });
  if (decided.count === 0) throw alreadyDecided('decided');

  const where = { sessionId: target.sessionId, sessionRoomId: target.sessionRoomId };
  await tx.changeLog.create({
    data: {
      actorId: userId,
      action: 'CANCELLATION_APPROVED',
      versionId: draft.id,
      details: {
        requestId: request.id,
        staffId: request.staffId,
        ...where,
        replacementStaffId,
        leftVacant: replacementStaffId === null,
        source,
      },
    },
  });
  if (standbyRowId !== null) {
    await tx.changeLog.create({
      data: {
        actorId: userId,
        action: 'STANDBY_ACTIVATED',
        versionId: draft.id,
        details: { requestId: request.id, staffId: replacementStaffId, ...where },
      },
    });
  }
  return { replacementStaffId, standbyActivated: standbyRowId !== null };
}

/**
 * Rejects a pending request. The roster does not change; the staff member gets a stored
 * notification (no version) and a live event. The note is kept in the change log row.
 */
export async function rejectCancellation(id: number, note: string | undefined, userId: number) {
  const outcome = await prisma.$transaction(async (tx) => {
    const request = await requireRequest(tx, id);
    assertPending(request);
    const decidedAt = new Date();
    const decided = await tx.cancellationRequest.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'REJECTED', decidedById: userId, decidedAt },
    });
    if (decided.count === 0) throw alreadyDecided('decided');

    const view = toCancellationView(request, note ?? null);
    const message = rejectMessage(dutyText(view.duty), note);
    await tx.notification.create({ data: { staffId: request.staffId, versionId: null, message } });
    await tx.changeLog.create({
      data: {
        actorId: userId,
        action: 'CANCELLATION_REJECTED',
        versionId: null,
        details: {
          requestId: id,
          staffId: request.staffId,
          assignmentId: request.assignmentId,
          note: note ?? null,
        },
      },
    });
    const latest = await latestPublished(tx);
    return {
      request: { ...view, status: 'REJECTED' as const, decidedAt },
      message,
      versionNo: latest?.versionNo ?? 0,
    };
  });

  // After the commit, as with publish: the stored row is the record, the event is a nudge.
  notifyStaff([outcome.request.staff.id], {
    versionNo: outcome.versionNo,
    message: outcome.message,
  });
  return { request: outcome.request };
}

/** The text the staff member reads when their request is rejected. */
function rejectMessage(duty: string, note: string | undefined): string {
  const base = `Your cancellation request for ${duty} was rejected. The duty stays yours.`;
  return note ? `${base} Note: ${note}` : base;
}

/** 409 while a draft is open: a quick revision would have to throw away or skip its edits. */
function draftOpen(): AppError {
  return new AppError(
    409,
    'DRAFT_OPEN',
    'A draft roster is open. Publish it or finish your edits first, then approve the cancellation.',
  );
}

/** V8: 409 with every failing reason, plus the staff who may take the seat instead. */
function replacementRefused(
  data: RosterData,
  staff: StaffInput,
  reasons: Reason[],
  target: Target,
  assignments: RosterData['assignments'],
  requesterId: number,
): AppError {
  const ctx = { staff: activeStaff(data), sessions: data.sessionIndex, assignments };
  const suggestions = describeCandidates(data, suggestReplacements(target, requesterId, ctx));
  return new AppError(409, 'RULE_VIOLATION', `${staff.code} cannot take this duty`, {
    reasons,
    suggestions,
  });
}
