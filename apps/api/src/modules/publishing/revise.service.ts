// Revise: starts a new draft from the latest published roster by copying its assignments.
// The published version is only read, never changed (BR-11).
import { AppError, conflict } from '../../core/errors';
import { prisma } from '../../core/prisma';
import { findDraft, versionView } from '../allocation/draft';
import type { Db } from '../allocation/roster-data';
import { isUniqueViolation } from '../masterdata/db-errors';

/** Copying a large roster can take longer than Prisma's 5 s default. */
const REVISE_TIMEOUT_MS = 30_000;

/**
 * Creates the next DRAFT version, based on the latest published one, holding a copy of its
 * assignments. 409 if a draft already exists or nothing has been published yet.
 */
export async function revise(actorId: number) {
  try {
    return await prisma.$transaction((tx) => createDraftFrom(tx, actorId), {
      timeout: REVISE_TIMEOUT_MS,
    });
  } catch (err) {
    // Two revises at once: the one-draft index (or the unique versionNo) stops the second.
    if (isUniqueViolation(err)) {
      throw conflict('Another draft was created at the same time. Reload and try again.');
    }
    throw err;
  }
}

/**
 * The revise steps inside an open transaction: refuse if a draft exists or nothing is published,
 * then create the next draft as a copy of the latest published version. Shared with quickRevision.
 */
export async function createDraftFrom(tx: Db, actorId: number) {
  if (await findDraft(tx)) {
    throw new AppError(
      409,
      'DRAFT_EXISTS',
      'A draft already exists. Publish or keep editing it instead of revising again.',
    );
  }
  const latest = await tx.rosterVersion.findFirst({
    where: { status: 'PUBLISHED' },
    orderBy: { versionNo: 'desc' },
  });
  if (!latest) {
    throw new AppError(
      409,
      'NOTHING_PUBLISHED',
      'No roster has been published yet. Generate and publish a draft first.',
    );
  }

  const newest = await tx.rosterVersion.aggregate({ _max: { versionNo: true } });
  const versionNo = (newest._max.versionNo ?? 0) + 1;
  const draft = await tx.rosterVersion.create({
    data: { versionNo, status: 'DRAFT', basedOnId: latest.id, createdById: actorId },
  });

  const rows = await tx.assignment.findMany({
    where: { versionId: latest.id },
    orderBy: { id: 'asc' },
  });
  if (rows.length > 0) {
    await tx.assignment.createMany({
      data: rows.map((r) => ({
        versionId: draft.id,
        staffId: r.staffId,
        sessionId: r.sessionId,
        sessionRoomId: r.sessionRoomId,
        kind: r.kind,
        source: r.source,
      })),
    });
  }
  await tx.changeLog.create({
    data: {
      actorId,
      action: 'DRAFT_CREATED',
      versionId: draft.id,
      details: { versionNo, basedOnVersionId: latest.id, copied: rows.length },
    },
  });

  return { version: versionView(draft), basedOnVersionNo: latest.versionNo, copied: rows.length };
}
