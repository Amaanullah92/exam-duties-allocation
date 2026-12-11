// Draft version guards and the allocation module's 409 errors. Only the DRAFT version may change;
// published versions are read only (BR-11, V10).
import type { Reason } from '@exam-duties/engine';
import type { RosterVersion, VersionStatus } from '../../generated/prisma/client';
import { AppError } from '../../core/errors';
import type { Db } from './roster-data';

/** The one DRAFT version, or null. A partial unique index allows at most one. */
export function findDraft(db: Db): Promise<RosterVersion | null> {
  return db.rosterVersion.findFirst({ where: { status: 'DRAFT' } });
}

/** The DRAFT version, or 409 NO_DRAFT. */
export async function requireDraft(db: Db): Promise<RosterVersion> {
  const draft = await findDraft(db);
  if (!draft) {
    throw new AppError(
      409,
      'NO_DRAFT',
      'There is no draft roster. Generate one, or revise the published roster first.',
    );
  }
  return draft;
}

/** Refuses any change to an assignment that belongs to a published version. */
export function assertDraftVersion(version: { status: VersionStatus; versionNo: number }): void {
  if (version.status !== 'DRAFT') {
    throw new AppError(
      409,
      'VERSION_PUBLISHED',
      `Version ${version.versionNo} is published and cannot be changed. Revise the roster to make a new draft.`,
    );
  }
}

/** 409 when a published version exists but no draft: generate must not touch published duties. */
export function reviseFirst(): AppError {
  return new AppError(
    409,
    'REVISE_FIRST',
    'A roster is already published. Revise it to create a new draft before generating.',
  );
}

/** 409 RULE_VIOLATION with every failing reason from the engine (V7). */
export function ruleViolation(staffCode: string, reasons: Reason[]): AppError {
  return new AppError(409, 'RULE_VIOLATION', `${staffCode} cannot take this duty`, { reasons });
}

/** 409 when a room already has all the invigilators it needs. */
export function roomFull(roomName: string, required: number): AppError {
  return new AppError(
    409,
    'ROOM_FULL',
    `${roomName} already has ${required} of ${required} invigilators. Replace or remove one first.`,
  );
}

/** 409 when a session already has all its standby positions filled. */
export function standbyFull(standbyCount: number): AppError {
  return new AppError(
    409,
    'STANDBY_FULL',
    `This session already has ${standbyCount} of ${standbyCount} standby staff.`,
  );
}

/** The version fields the draft screen needs. */
export function versionView(v: RosterVersion) {
  return {
    id: v.id,
    versionNo: v.versionNo,
    status: v.status,
    basedOnId: v.basedOnId,
    createdAt: v.createdAt,
  };
}
