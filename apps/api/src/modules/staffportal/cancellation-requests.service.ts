// Cancellation requests: a staff member asks to be let off one of their own published primary
// duties (FR-14). The duty stays assigned until the coordinator approves (BR-10). This file has
// the request itself and the lists; approve and reject are in cancellation-decisions.service.ts.
import { checkCandidate, suggestReplacements } from '@exam-duties/engine';
import { AppError, badRequest, notFound } from '../../core/errors';
import { prisma } from '../../core/prisma';
import {
  activeStaff,
  assignmentsWithout,
  loadRosterData,
  targetOf,
  toAssignmentInput,
} from '../allocation/roster-data';
import {
  describeCandidates,
  describeReasons,
  type CandidateView,
  type StaffReasonsView,
} from '../allocation/roster-views';
import { readSnapshot } from '../publishing/snapshot';
import type { CancellationListQuery, CreateCancellationInput } from './cancellations.schemas';
import {
  isSameDuty,
  latestPublished,
  rejectNotes,
  requestInclude,
  requireRequest,
  toCancellationView,
  type CancellationView,
} from './cancellation-views';

/**
 * Saves a PENDING request for one of the caller's PRIMARY duties in the latest published version.
 * Another person's duty gives 404 (like a missing one), standby gives 400, a duty from an older
 * version gives 409 NOT_CURRENT, and a second request for the same duty gives 409 ALREADY_PENDING.
 */
export async function requestCancellation(
  staffId: number,
  userId: number,
  input: CreateCancellationInput,
): Promise<CancellationView> {
  return prisma.$transaction(async (tx) => {
    const duty = await tx.assignment.findUnique({ where: { id: input.assignmentId } });
    if (!duty || duty.staffId !== staffId) {
      throw notFound('This duty does not exist or is not yours.');
    }
    if (duty.kind !== 'PRIMARY') {
      throw badRequest('Only a room duty can be cancelled. Standby is not a duty yet.');
    }
    const latest = await latestPublished(tx);
    if (!latest || duty.versionId !== latest.id) {
      throw new AppError(
        409,
        'NOT_CURRENT',
        'This duty is not in the current roster. Reload My duties and try again.',
      );
    }
    // Matched by seat, not row id, so a request made on an older version still counts.
    const pending = await tx.cancellationRequest.findFirst({
      where: { staffId, status: 'PENDING', assignment: { sessionRoomId: duty.sessionRoomId } },
    });
    if (pending) {
      throw new AppError(
        409,
        'ALREADY_PENDING',
        'You already have a pending cancellation request for this duty.',
      );
    }

    const created = await tx.cancellationRequest.create({
      data: { assignmentId: duty.id, staffId, reason: input.reason },
      include: requestInclude,
    });
    await tx.changeLog.create({
      data: {
        actorId: userId,
        action: 'CANCELLATION_REQUESTED',
        versionId: latest.id,
        details: {
          requestId: created.id,
          assignmentId: duty.id,
          staffId,
          sessionId: duty.sessionId,
          sessionRoomId: duty.sessionRoomId,
          reason: input.reason,
        },
      },
    });
    return toCancellationView(created);
  });
}

/** A staff member's request plus the id of that duty in the current roster (null if it is gone). */
export type MyCancellationView = CancellationView & { currentAssignmentId: number | null };

/** The caller's own requests, newest first. */
export async function listMyCancellations(staffId: number): Promise<MyCancellationView[]> {
  const rows = await prisma.cancellationRequest.findMany({
    where: { staffId },
    include: requestInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  const notes = await rejectNotes(
    prisma,
    rows.map((r) => r.id),
  );
  const latest = await latestPublished(prisma);
  const current = latest ? (readSnapshot(latest.snapshot)?.assignments ?? []) : [];

  return rows.map((row) => {
    // Lets My duties put the "pending" badge on the right row of the current version.
    const seat = current.find((a) =>
      isSameDuty(
        { staffId: a.staff.id, kind: a.kind, sessionRoomId: a.sessionRoom?.id ?? null },
        row,
      ),
    );
    return {
      ...toCancellationView(row, notes.get(row.id) ?? null),
      currentAssignmentId: seat?.id ?? null,
    };
  });
}

/** Every request, or only those with the given status. Newest first. */
export async function listCancellations(query: CancellationListQuery) {
  const rows = await prisma.cancellationRequest.findMany({
    where: query.status ? { status: query.status } : {},
    include: requestInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  const notes = await rejectNotes(
    prisma,
    rows.map((r) => r.id),
  );
  return rows.map((row) => toCancellationView(row, notes.get(row.id) ?? null));
}

/** Who may take the cancelled seat, and who may not with the engine's reasons. */
export type ReplacementOptions = {
  /** False when the duty is no longer in the current roster, so it cannot be approved. */
  inCurrentRoster: boolean;
  /** Eligible staff: standby of that session first, then fewest hours (engine order). */
  suggestions: CandidateView[];
  ineligible: StaffReasonsView[];
};

/** One request; a pending one also gets the replacement options from the latest published roster. */
export async function getCancellation(id: number) {
  const row = await requireRequest(prisma, id);
  const notes = await rejectNotes(prisma, [row.id]);
  const request = toCancellationView(row, notes.get(row.id) ?? null);
  if (row.status !== 'PENDING') return { request, options: null };
  return { request, options: await replacementOptions(row) };
}

async function replacementOptions(
  row: Parameters<typeof isSameDuty>[1],
): Promise<ReplacementOptions> {
  const latest = await latestPublished(prisma);
  const data = latest ? await loadRosterData(prisma, latest.id) : null;
  const seat = data?.assignmentRows.find((a) => isSameDuty(a, row));
  if (!data || !seat) return { inCurrentRoster: false, suggestions: [], ineligible: [] };

  // The requester's own seat is left out, as it will be when the request is approved.
  const target = targetOf(toAssignmentInput(seat));
  const staff = activeStaff(data);
  const ctx = {
    staff,
    sessions: data.sessionIndex,
    assignments: assignmentsWithout(data, seat.id),
  };
  const suggestions = suggestReplacements(target, row.staffId, ctx);
  const eligibleIds = new Set(suggestions.map((c) => c.staffId));
  const ineligible = staff
    .filter((s) => s.id !== row.staffId && !eligibleIds.has(s.id))
    .map((s) => ({ staffId: s.id, reasons: checkCandidate(s, target, ctx).reasons }));
  return {
    inCurrentRoster: true,
    suggestions: describeCandidates(data, suggestions),
    ineligible: describeReasons(data, ineligible),
  };
}
