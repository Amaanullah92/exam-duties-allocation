// The read-only guard for published roster versions (BR-11, V10). Every write the publishing
// module makes to a version row goes through here, so a published version can never change.
import type { Prisma, RosterVersion } from '../../generated/prisma/client';
import { notFound } from '../../core/errors';
import { assertDraftVersion } from '../allocation/draft';
import type { Db } from '../allocation/roster-data';

/** The version with this id, or 404. */
export async function requireVersion(db: Db, versionId: number): Promise<RosterVersion> {
  const version = await db.rosterVersion.findUnique({ where: { id: versionId } });
  if (!version) throw notFound(`Roster version ${versionId} does not exist`);
  return version;
}

/**
 * Allows a change only to a DRAFT version: 404 if it is missing, 409 VERSION_PUBLISHED if it is
 * published. Uses the allocation module's check so both modules refuse with the same code and message.
 */
export async function assertVersionWritable(db: Db, versionId: number): Promise<RosterVersion> {
  const version = await requireVersion(db, versionId);
  assertDraftVersion(version);
  return version;
}

/** The fields publish sets on the draft row. */
export type PublishFields = {
  publishedById: number;
  publishedAt: Date;
  snapshot: Prisma.InputJsonValue;
};

/**
 * Turns the draft into a published version. The update only matches a row that is still DRAFT,
 * so a version that is already published is never touched, even if two publishes run at once.
 */
export async function markPublished(
  tx: Db,
  draft: RosterVersion,
  fields: PublishFields,
): Promise<void> {
  const result = await tx.rosterVersion.updateMany({
    where: { id: draft.id, status: 'DRAFT' },
    data: { status: 'PUBLISHED', ...fields },
  });
  if (result.count === 0) {
    assertDraftVersion({ status: 'PUBLISHED', versionNo: draft.versionNo });
  }
}
