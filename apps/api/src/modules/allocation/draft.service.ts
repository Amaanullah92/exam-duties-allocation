// The draft roster: reading it (with workloads and stale-row conflicts) and generating it
// with the engine's greedy allocate().
import {
  allocate,
  checkCandidate,
  staffLoad,
  type Reason,
  type StandbyShortfall,
  type Vacancy,
} from '@exam-duties/engine';
import type { RosterVersion } from '../../generated/prisma/client';
import { conflict } from '../../core/errors';
import { prisma } from '../../core/prisma';
import { isUniqueViolation } from '../masterdata/db-errors';
import type { GenerateInput } from './allocation.schemas';
import { findDraft, reviseFirst, versionView } from './draft';
import {
  compareCodes,
  findStaffInput,
  loadRosterData,
  targetOf,
  type Db,
  type RosterData,
} from './roster-data';
import {
  describeAssignment,
  describeReasons,
  sessionRoomView,
  sessionView,
  staffRef,
  type AssignmentView,
} from './roster-views';

/** Generate can write hundreds of rows; Prisma's 5 s default is too tight on a slow laptop. */
const GENERATE_TIMEOUT_MS = 30_000;

/** Duty count and hours of one staff member in the draft. */
export type WorkloadRow = ReturnType<typeof staffRef> & {
  active: boolean;
  duties: number;
  hours: number;
};

/** A draft row that breaks a rule now, e.g. because master data changed after it was made. */
export type ConflictRow = { assignment: AssignmentView; reasons: Reason[] };

/**
 * The current draft with its assignments, each staff member's workload and any rows that
 * break a rule now. Null when there is no draft.
 */
export async function getDraft() {
  const draft = await findDraft(prisma);
  if (!draft) return null;
  const data = await loadRosterData(prisma, draft.id);
  return {
    version: versionView(draft),
    assignments: data.assignmentRows.map((row) => describeAssignment(data, row)),
    workload: workload(data),
    conflicts: findConflicts(data),
  };
}

/** Every active staff member plus anyone still holding a row, with duties and hours (V6). */
function workload(data: RosterData): WorkloadRow[] {
  const holders = new Set(data.assignments.map((a) => a.staffId));
  return data.staff
    .filter((s) => s.active || holders.has(s.id))
    .sort((a, b) => compareCodes(a.code, b.code))
    .map((s) => {
      const load = staffLoad(s.id, data.assignments, data.sessionIndex);
      return { ...staffRef(data, s.id), active: s.active, duties: load.duties, hours: load.hours };
    });
}

/**
 * Rows of a version that break a rule now. Takes any client, so publish and quick revision can
 * check, inside their transaction, exactly the rows they are about to freeze.
 */
export async function listConflicts(db: Db, versionId: number): Promise<ConflictRow[]> {
  return findConflicts(await loadRosterData(db, versionId));
}

/**
 * Re-checks every draft row against today's master data. Each row is checked as if it were
 * being added now: the context holds every other row, but not the row itself.
 */
function findConflicts(data: RosterData): ConflictRow[] {
  const conflicts: ConflictRow[] = [];
  data.assignments.forEach((assignment, i) => {
    const staff = findStaffInput(data, assignment.staffId);
    if (!staff) return;
    const others = data.assignments.filter((_, j) => j !== i);
    const check = checkCandidate(staff, targetOf(assignment), {
      sessions: data.sessionIndex,
      assignments: others,
    });
    if (!check.ok) {
      conflicts.push({
        assignment: describeAssignment(data, data.assignmentRows[i]),
        reasons: check.reasons,
      });
    }
  });
  return conflicts;
}

/**
 * Runs the greedy allocation on the draft in one transaction. "fill" keeps existing rows,
 * "reset" removes them first. Creates version 1 if nothing exists yet.
 */
export async function generate(mode: GenerateInput['mode'], actorId: number) {
  try {
    return await prisma.$transaction((tx) => generateIn(tx, mode, actorId), {
      timeout: GENERATE_TIMEOUT_MS,
    });
  } catch (err) {
    // Two first-time generates at once: the one-draft index stops the second.
    if (isUniqueViolation(err)) {
      throw conflict('Another draft was created at the same time. Reload and try again.');
    }
    throw err;
  }
}

async function generateIn(tx: Db, mode: GenerateInput['mode'], actorId: number) {
  const draft = await findOrCreateDraft(tx, actorId);
  const removed =
    mode === 'reset'
      ? (await tx.assignment.deleteMany({ where: { versionId: draft.id } })).count
      : 0;

  const data = await loadRosterData(tx, draft.id);
  const result = allocate({
    staff: data.staff,
    sessions: data.sessions,
    sessionRooms: data.sessionRooms,
    existing: data.assignments,
  });

  if (result.assignments.length > 0) {
    await tx.assignment.createMany({
      data: result.assignments.map((a) => ({ ...a, versionId: draft.id, source: 'AUTO' as const })),
    });
  }
  const counts = { created: result.assignments.length, kept: data.assignments.length, removed };
  await tx.changeLog.create({
    data: {
      actorId,
      action: 'ALLOCATION_GENERATED',
      versionId: draft.id,
      details: {
        mode,
        ...counts,
        vacancies: result.vacancies.length,
        standbyShortfalls: result.standbyShortfalls.length,
      },
    },
  });

  return {
    versionId: draft.id,
    versionNo: draft.versionNo,
    mode,
    counts,
    vacancies: result.vacancies.map((v) => describeVacancy(data, v)),
    standbyShortfalls: result.standbyShortfalls.map((s) => describeShortfall(data, s)),
  };
}

/** The draft to work on. Version 1 is created only if no version was ever published. */
async function findOrCreateDraft(tx: Db, actorId: number): Promise<RosterVersion> {
  const draft = await findDraft(tx);
  if (draft) return draft;
  const published = await tx.rosterVersion.findFirst({ where: { status: 'PUBLISHED' } });
  if (published) throw reviseFirst();

  const created = await tx.rosterVersion.create({
    data: { versionNo: 1, status: 'DRAFT', createdById: actorId },
  });
  await tx.changeLog.create({
    data: { actorId, action: 'DRAFT_CREATED', versionId: created.id, details: { versionNo: 1 } },
  });
  return created;
}

function describeVacancy(data: RosterData, v: Vacancy) {
  const room = data.sessionRoomById.get(v.sessionRoomId);
  return {
    seatNo: v.seatNo,
    session: sessionView(data, room?.sessionId ?? 0),
    sessionRoom: sessionRoomView(data, v.sessionRoomId),
    reasonsByStaff: describeReasons(data, v.reasonsByStaff),
    reasonCounts: v.reasonCounts,
  };
}

function describeShortfall(data: RosterData, s: StandbyShortfall) {
  return {
    positionNo: s.positionNo,
    session: sessionView(data, s.sessionId),
    reasonsByStaff: describeReasons(data, s.reasonsByStaff),
    reasonCounts: s.reasonCounts,
  };
}
