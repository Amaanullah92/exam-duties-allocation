// diffVersions: what changed for each staff member between two roster versions.
import { groupByStaff } from './load';
import type { AssignmentInput, StaffChange } from './types';

/** Identifies a duty for comparison: same kind, session and room means the same duty. */
function dutyKey(a: AssignmentInput): string {
  return `${a.kind}|${a.sessionId}|${a.sessionRoomId ?? '-'}`;
}

/** Items of `from` whose duty is not in `other`. */
function missingFrom(from: AssignmentInput[], other: AssignmentInput[]): AssignmentInput[] {
  const keys = new Set(other.map(dutyKey));
  return from.filter((a) => !keys.has(dutyKey(a)));
}

/**
 * Compares two versions and returns, per changed staff member, the duties added and removed.
 * Used for notifications and the change log. Unchanged staff are left out; output is sorted by staff id.
 */
export function diffVersions(
  oldAssignments: readonly AssignmentInput[],
  newAssignments: readonly AssignmentInput[],
): StaffChange[] {
  const before = groupByStaff(oldAssignments);
  const after = groupByStaff(newAssignments);
  const staffIds = [...new Set([...before.keys(), ...after.keys()])].sort((a, b) => a - b);

  const changes: StaffChange[] = [];
  for (const staffId of staffIds) {
    const oldOwn = before.get(staffId) ?? [];
    const newOwn = after.get(staffId) ?? [];
    const added = missingFrom(newOwn, oldOwn);
    const removed = missingFrom(oldOwn, newOwn);
    if (added.length > 0 || removed.length > 0) changes.push({ staffId, added, removed });
  }
  return changes;
}
