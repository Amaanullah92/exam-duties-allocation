// Shared validation pieces for master data: ids, calendar dates and minute-of-day times.
import { z } from 'zod';
import { AppError } from '../../core/errors';

/** Minutes in one day. Times run from 0 (00:00) up to 1440 (24:00). */
export const MINUTES_PER_DAY = 1440;

/** True when the text is YYYY-MM-DD and names a real day, so 2027-02-30 is refused. */
export function isRealDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) {
    return false;
  }
  const [year, month, day] = match.slice(1).map(Number);
  // Date.UTC rolls an impossible day over (30 Feb becomes 2 Mar), so only a real date comes back unchanged.
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/** A calendar date written as YYYY-MM-DD. */
export const dateField = z
  .string({ error: 'Date is required' })
  .refine(isRealDate, 'Enter a real date as YYYY-MM-DD');

/** Start time in minutes from midnight: 0 (00:00) to 1439 (23:59). */
export const startMinField = z
  .number({ error: 'Start time must be a number of minutes' })
  .int('Start time must be a whole number of minutes')
  .min(0, 'Start time cannot be before 00:00')
  .max(MINUTES_PER_DAY - 1, 'Start time must be before 24:00');

/** End time in minutes from midnight: 1 (00:01) to 1440 (24:00). */
export const endMinField = z
  .number({ error: 'End time must be a number of minutes' })
  .int('End time must be a whole number of minutes')
  .min(1, 'End time must be after 00:00')
  .max(MINUTES_PER_DAY, 'End time cannot be after 24:00');

/** Message used wherever a time range is checked. */
export const END_AFTER_START = 'End time must be after start time';

/** A positive whole-number id sent inside a JSON body. */
export const bodyIdField = (label: string) =>
  z
    .number({ error: `${label} must be a number` })
    .int(`${label} must be a whole number`)
    .positive(`${label} must be a positive id`);

/** A positive whole-number id in the URL. URL params are strings, so "12" becomes 12 and "abc" fails. */
export const pathIdField = z.coerce
  .number({ error: 'Id must be a number' })
  .int('Id must be a whole number')
  .positive('Id must be a positive number');

/** Params for routes like /staff/:id. */
export const idParams = z.object({ id: pathIdField });

/** The parsed :id param. */
export type IdParams = z.infer<typeof idParams>;

/**
 * A 400 in the same shape as zod errors, for rules the service checks after merging
 * a partial update with the stored row (e.g. maxPerDay <= maxDuties).
 */
export function fieldError(path: string, message: string) {
  return new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', [{ path, message }]);
}

/** Throws a 400 on endMin when the range does not end after it starts. */
export function assertEndAfterStart(startMin: number, endMin: number) {
  if (endMin <= startMin) {
    throw fieldError('endMin', END_AFTER_START);
  }
}
