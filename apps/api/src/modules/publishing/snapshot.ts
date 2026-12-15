// The frozen copy of a roster stored on a version when it is published. It holds names, rooms,
// courses and times as text, so renaming a room or a staff member later never changes it.
import { prisma } from '../../core/prisma';
import type { Db, RosterData } from '../allocation/roster-data';
import { describeAssignment, type AssignmentView } from '../allocation/roster-views';
import { listVacancies } from '../allocation/vacancies.service';

/** Open primary seats and open standby positions when the version was published. */
export type VacancyCounts = { openSeats: number; openStandby: number };

/** Totals shown in the versions list without reading every assignment. */
export type SnapshotCounts = VacancyCounts & {
  assignments: number;
  primary: number;
  standby: number;
};

/** What `RosterVersion.snapshot` holds for a published version. */
export type Snapshot = {
  versionNo: number;
  counts: SnapshotCounts;
  assignments: AssignmentView[];
};

/** Builds the snapshot of a version from its loaded rows and its vacancy counts. */
export function buildSnapshot(
  versionNo: number,
  data: RosterData,
  vacancies: VacancyCounts,
): Snapshot {
  const assignments = data.assignmentRows.map((row) => describeAssignment(data, row));
  const primary = assignments.filter((a) => a.kind === 'PRIMARY').length;
  return {
    versionNo,
    counts: {
      assignments: assignments.length,
      primary,
      standby: assignments.length - primary,
      ...vacancies,
    },
    assignments,
  };
}

/** Reads a stored snapshot back. It is only ever written by buildSnapshot, so the shape is known. */
export function readSnapshot(json: unknown): Snapshot | null {
  return json && typeof json === 'object' ? (json as Snapshot) : null;
}

/**
 * Open seats and open standby positions of a version, counted from the allocation module's vacancy
 * list. Pass the transaction client to count a draft that is not committed yet (quick revision).
 */
export async function countVacancies(versionId: number, db: Db = prisma): Promise<VacancyCounts> {
  const { seats, standby } = await listVacancies(versionId, db);
  return {
    openSeats: seats.reduce((sum, s) => sum + s.openSeatNos.length, 0),
    openStandby: standby.reduce((sum, s) => sum + s.openPositionNos.length, 0),
  };
}
