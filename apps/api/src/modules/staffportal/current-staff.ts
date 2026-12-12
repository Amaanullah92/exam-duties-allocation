// Finds which staff member is calling a /me route. The id always comes from the verified token,
// never from the request, so a staff member can only reach their own data.
import type { Request } from 'express';
import { forbidden } from '../../core/errors';

/** The caller's staff id. requireRole('STAFF') runs first; a staff token without one is refused. */
export function currentStaffId(req: Request): number {
  const staffId = req.user?.staffId;
  if (staffId === null || staffId === undefined) {
    throw forbidden();
  }
  return staffId;
}
