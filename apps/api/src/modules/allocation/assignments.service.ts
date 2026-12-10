// Manual changes to the draft: add, replace and remove one assignment. Add and replace are
// checked with the engine first; a failing rule saves nothing (FR-09, V7).
import { checkCandidate, type AssignmentInput, type Target } from '@exam-duties/engine';
import { badRequest, notFound } from '../../core/errors';
import { prisma } from '../../core/prisma';
import type { AddAssignmentInput } from './allocation.schemas';
import { assertDraftVersion, requireDraft, roomFull, ruleViolation, standbyFull } from './draft';
import {
  assignmentsWithout,
  findStaffInput,
  loadRosterData,
  rowOf,
  targetOf,
  type Db,
  type RosterData,
} from './roster-data';
import { describeAssignment } from './roster-views';

/** Puts a staff member on a seat or standby position of the draft. */
export async function addAssignment(input: AddAssignmentInput, actorId: number) {
  return prisma.$transaction(async (tx) => {
    const draft = await requireDraft(tx);
    const data = await loadRosterData(tx, draft.id);
    const target = resolveAddTarget(data, input);
    assertSlotOpen(data, target);
    const { movedFromStandby } = await checkAndLeaveStandby(
      tx,
      data,
      input.staffId,
      target,
      data.assignments,
    );

    const created = await tx.assignment.create({
      data: { versionId: draft.id, staffId: input.staffId, ...target, source: 'MANUAL' },
    });
    await tx.changeLog.create({
      data: {
        actorId,
        action: 'ASSIGNMENT_ADDED',
        versionId: draft.id,
        details: {
          assignmentId: created.id,
          staffId: input.staffId,
          ...target,
          movedFromStandby,
        },
      },
    });
    return describeAssignment(data, created);
  });
}

/** Gives an existing draft assignment to another staff member. */
export async function replaceAssignment(assignmentId: number, staffId: number, actorId: number) {
  return prisma.$transaction(async (tx) => {
    const row = await findAssignmentInDraft(tx, assignmentId);
    if (row.staffId === staffId) {
      throw badRequest('This staff member already holds this assignment');
    }
    const data = await loadRosterData(tx, row.versionId);
    // The row being replaced must not count against the new person (engine notes).
    const { movedFromStandby } = await checkAndLeaveStandby(
      tx,
      data,
      staffId,
      targetOf(row),
      assignmentsWithout(data, row.id),
    );

    const updated = await tx.assignment.update({
      where: { id: row.id },
      data: { staffId, source: 'MANUAL' },
    });
    await tx.changeLog.create({
      data: {
        actorId,
        action: 'ASSIGNMENT_REPLACED',
        versionId: row.versionId,
        details: {
          assignmentId: row.id,
          fromStaffId: row.staffId,
          toStaffId: staffId,
          movedFromStandby,
        },
      },
    });
    return describeAssignment(data, updated);
  });
}

/** Removes one draft assignment; its seat shows up as a vacancy again. */
export async function removeAssignment(assignmentId: number, actorId: number): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const row = await findAssignmentInDraft(tx, assignmentId);
    await tx.assignment.delete({ where: { id: row.id } });
    await tx.changeLog.create({
      data: {
        actorId,
        action: 'ASSIGNMENT_REMOVED',
        versionId: row.versionId,
        details: {
          assignmentId: row.id,
          staffId: row.staffId,
          sessionId: row.sessionId,
          sessionRoomId: row.sessionRoomId,
          kind: row.kind,
        },
      },
    });
  });
}

/**
 * The engine check shared by add and replace. A failing rule throws 409 RULE_VIOLATION with
 * every reason before anything is written (V7); an unknown staff id gives 400. If the person is standby in the target
 * session, their standby row is deleted so they can take the seat (one row per session).
 * `assignments` must not contain the row being replaced.
 */
async function checkAndLeaveStandby(
  tx: Db,
  data: RosterData,
  staffId: number,
  target: Target,
  assignments: AssignmentInput[],
): Promise<{ movedFromStandby: boolean }> {
  const staff = findStaffInput(data, staffId);
  if (!staff) throw badRequest(`Staff member ${staffId} does not exist`);
  const check = checkCandidate(staff, target, { sessions: data.sessionIndex, assignments });
  if (!check.ok) throw ruleViolation(staff.code, check.reasons);
  if (check.ownStandby) {
    await tx.assignment.delete({ where: { id: rowOf(data, check.ownStandby).id } });
  }
  return { movedFromStandby: check.ownStandby !== null };
}

/** The assignment, or 404; 409 if it belongs to a published version (V10). */
async function findAssignmentInDraft(tx: Db, assignmentId: number) {
  const row = await tx.assignment.findUnique({
    where: { id: assignmentId },
    include: { version: true },
  });
  if (!row) throw notFound(`Assignment ${assignmentId} not found`);
  assertDraftVersion(row.version);
  return row;
}

/** Turns the add body into an engine target; unknown ids in the body give 400. */
function resolveAddTarget(data: RosterData, input: AddAssignmentInput): Target {
  if (input.kind === 'PRIMARY') {
    const room = data.sessionRoomById.get(input.sessionRoomId);
    if (!room) throw badRequest(`Session room ${input.sessionRoomId} does not exist`);
    return { sessionId: room.sessionId, sessionRoomId: room.id, kind: 'PRIMARY' };
  }
  if (!data.sessionById.has(input.sessionId)) {
    throw badRequest(`Session ${input.sessionId} does not exist`);
  }
  return { sessionId: input.sessionId, sessionRoomId: null, kind: 'STANDBY' };
}

/** 409 when the room already has its required invigilators, or standby is already full. */
function assertSlotOpen(data: RosterData, target: Target): void {
  if (target.kind === 'PRIMARY') {
    const room = data.sessionRooms.find((r) => r.id === target.sessionRoomId);
    const filled = data.assignments.filter(
      (a) => a.kind === 'PRIMARY' && a.sessionRoomId === target.sessionRoomId,
    ).length;
    if (room && filled >= room.required) {
      throw roomFull(data.sessionRoomById.get(room.id)?.room.name ?? 'This room', room.required);
    }
    return;
  }
  const session = data.sessionById.get(target.sessionId);
  const filled = data.assignments.filter(
    (a) => a.kind === 'STANDBY' && a.sessionId === target.sessionId,
  ).length;
  if (session && filled >= session.standbyCount) throw standbyFull(session.standbyCount);
}
