// Publish: freezes the draft roster into a read-only version that staff can see, and records
// who is affected compared with the version it was revised from.
import { diffVersions, type AssignmentInput, type StaffChange } from '@exam-duties/engine';
import type { RosterVersion } from '../../generated/prisma/client';
import { AppError } from '../../core/errors';
import { prisma } from '../../core/prisma';
import { findDraft, versionView } from '../allocation/draft';
import { listConflicts } from '../allocation/draft.service';
import { loadRosterData, toAssignmentInput, type Db } from '../allocation/roster-data';
import { markPublished } from './immutability';
import { buildSnapshot, countVacancies } from './snapshot';

/** Snapshot, diff and notifications for a large roster can take longer than Prisma's 5 s default. */
const PUBLISH_TIMEOUT_MS = 30_000;

/**
 * Publishes the current draft. Refuses (409) when there is no draft or when a draft row breaks a
 * rule. Open seats are allowed and come back as a warning. Returns the staff ids whose duties
 * changed, so the caller can tell them in real time.
 */
export async function publish(actorId: number) {
  return prisma.$transaction(
    async (tx) => {
      const draft = await findDraft(tx);
      if (!draft) {
        throw new AppError(409, 'NO_DRAFT', 'There is no draft roster to publish.');
      }
      return publishIn(tx, draft.id, actorId);
    },
    { timeout: PUBLISH_TIMEOUT_MS },
  );
}

/**
 * The publish steps inside an open transaction: refuse if any row breaks a rule now, then
 * snapshot, mark published, notifications for the staff whose duties changed, and the
 * VERSION_PUBLISHED log. Shared with quickRevision.
 */
export async function publishIn(tx: Db, draftId: number, actorId: number) {
  // Checked inside the transaction, on the same rows that are frozen below: nothing can change
  // between the check and the publish.
  const conflicts = await listConflicts(tx, draftId);
  if (conflicts.length > 0) {
    throw new AppError(
      409,
      'DRAFT_HAS_CONFLICTS',
      `The draft has ${conflicts.length} assignment(s) that break a rule. Replace or remove them before publishing.`,
      { conflicts },
    );
  }
  const vacancies = await countVacancies(draftId, tx);

  const draft = await tx.rosterVersion.findUniqueOrThrow({ where: { id: draftId } });
  const data = await loadRosterData(tx, draft.id);
  const snapshot = buildSnapshot(draft.versionNo, data, vacancies);
  const publishedAt = new Date();
  await markPublished(tx, draft, { publishedById: actorId, publishedAt, snapshot });

  const changes = await changesSinceBase(tx, draft, data.assignments);
  if (changes.length > 0) {
    await tx.notification.createMany({
      data: changes.map((c) => ({
        staffId: c.staffId,
        versionId: draft.id,
        message: notificationMessage(draft.versionNo, c),
      })),
    });
  }

  const changedStaff = changes.map((c) => ({
    staffId: c.staffId,
    added: c.added.length,
    removed: c.removed.length,
  }));
  await tx.changeLog.create({
    data: {
      actorId,
      action: 'VERSION_PUBLISHED',
      versionId: draft.id,
      details: { versionNo: draft.versionNo, basedOnVersionId: draft.basedOnId, changedStaff },
    },
  });

  const hasVacancies = vacancies.openSeats > 0 || vacancies.openStandby > 0;
  return {
    version: {
      ...versionView(draft),
      status: 'PUBLISHED' as const,
      publishedAt,
      publishedById: actorId,
    },
    counts: snapshot.counts,
    warning: hasVacancies ? vacancies : null,
    changedStaffIds: changes.map((c) => c.staffId),
  };
}

/**
 * Who gained or lost duties compared with the version this draft was revised from.
 * Version 1 has no base, so nobody is listed.
 */
async function changesSinceBase(
  tx: Db,
  draft: RosterVersion,
  newAssignments: AssignmentInput[],
): Promise<StaffChange[]> {
  if (draft.basedOnId === null) return [];
  // The base version is published, so its rows are still in the database unchanged.
  const baseRows = await tx.assignment.findMany({
    where: { versionId: draft.basedOnId },
    orderBy: { id: 'asc' },
  });
  return diffVersions(baseRows.map(toAssignmentInput), newAssignments);
}

/** The text a staff member sees about their changed duties. */
function notificationMessage(versionNo: number, change: StaffChange): string {
  return (
    `Roster version ${versionNo} is published. Your duties changed: ` +
    `${change.added.length} added, ${change.removed.length} removed.`
  );
}
