// Quick revision: revise the published roster, apply one change and publish it again, all in one
// transaction, so staff never see a half-done change (PRD 8). Used by cancellation approval.
import { conflict } from '../../core/errors';
import { prisma } from '../../core/prisma';
import type { Db } from '../allocation/roster-data';
import { isUniqueViolation } from '../masterdata/db-errors';
import { publishIn } from './publish.service';
import { createDraftFrom } from './revise.service';

/** Same limit as publish and revise: copying and publishing a large roster takes a while. */
const QUICK_REVISION_TIMEOUT_MS = 30_000;

/** The new draft as the change sees it. */
export type QuickDraft = { id: number; versionNo: number };

/** The one change to make in the new draft. It may throw to cancel the whole revision. */
export type QuickChange<T> = (tx: Db, draft: QuickDraft) => Promise<T>;

/**
 * Creates the next version from the latest published one, runs `applyChange` on it, and publishes
 * it with snapshot, notifications and change log. If anything throws, nothing is saved.
 * 409 DRAFT_EXISTS when a draft is already open, 409 NOTHING_PUBLISHED before the first publish,
 * 409 DRAFT_HAS_CONFLICTS when any row of the new version breaks a rule (the same check as publish).
 * Returns the publish result (with changedStaffIds) plus what the change returned.
 */
export async function quickRevision<T>(actorId: number, applyChange: QuickChange<T>) {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const { version } = await createDraftFrom(tx, actorId);
        const change = await applyChange(tx, { id: version.id, versionNo: version.versionNo });
        // Refuses with 409 DRAFT_HAS_CONFLICTS if any row of the new version breaks a rule now.
        const published = await publishIn(tx, version.id, actorId);
        return { ...published, change };
      },
      { timeout: QUICK_REVISION_TIMEOUT_MS },
    );
  } catch (err) {
    // Two changes at once: the one-draft index (or the unique versionNo) stops the second.
    if (isUniqueViolation(err)) {
      throw conflict('Another change was saved at the same time. Reload and try again.');
    }
    throw err;
  }
}
