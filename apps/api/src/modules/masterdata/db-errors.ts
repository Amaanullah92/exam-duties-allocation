// Turns Prisma's "unique value already exists" error into a clear 409 for the client.
import { conflict } from '../../core/errors';

/** True when Prisma refused a write because a unique index already holds that value (code P2002). */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2002';
}

/**
 * Returns a 409 with the given message for a unique violation, otherwise the error unchanged.
 * Services check for duplicates first to give a specific message; this covers two requests
 * that pass the check at the same time, where the database index is the final guard.
 */
export function conflictIfDuplicate(err: unknown, message: string): unknown {
  return isUniqueViolation(err) ? conflict(message) : err;
}
