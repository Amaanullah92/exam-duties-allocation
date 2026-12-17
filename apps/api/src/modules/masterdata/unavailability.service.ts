// Unavailability logic: turns each input mode into time ranges and stores, lists or deletes them.
import { badRequest, notFound } from '../../core/errors';
import { prisma } from '../../core/prisma';
import { MINUTES_PER_DAY } from '../../core/common.schemas';
import { findStaffOrThrow } from './staff.service';
import type { AddUnavailabilityInput } from './unavailability.schemas';

/** One blocked time span on one date. Every mode becomes a list of these. */
export type TimeRange = { date: string; startMin: number; endMin: number };

/** Lists a staff member's unavailability by date and start time. 404 if the staff member is missing. */
export async function listUnavailability(staffId: number) {
  await findStaffOrThrow(staffId);
  return prisma.unavailability.findMany({
    where: { staffId },
    orderBy: [{ date: 'asc' }, { startMin: 'asc' }],
  });
}

/** Saves the ranges for the chosen mode and returns the created rows. */
export async function addUnavailability(staffId: number, input: AddUnavailabilityInput) {
  await findStaffOrThrow(staffId);
  const ranges = await toRanges(input);
  // One insert for all rows, so either every range is saved or none.
  return prisma.unavailability.createManyAndReturn({
    data: ranges.map((range) => ({ ...range, staffId, note: input.note ?? null })),
  });
}

/** Deletes one range. A range that belongs to another staff member counts as not found. */
export async function deleteUnavailability(staffId: number, unavailabilityId: number) {
  const { count } = await prisma.unavailability.deleteMany({
    where: { id: unavailabilityId, staffId },
  });
  if (count === 0) {
    throw notFound(`Unavailability ${unavailabilityId} not found for staff member ${staffId}`);
  }
}

/** Converts any input mode into date + minute ranges, the one format the engine checks. */
export async function toRanges(input: AddUnavailabilityInput): Promise<TimeRange[]> {
  switch (input.mode) {
    case 'WHOLE_DAY':
      return [{ date: input.date, startMin: 0, endMin: MINUTES_PER_DAY }];
    case 'RANGE':
      return [{ date: input.date, startMin: input.startMin, endMin: input.endMin }];
    case 'SESSIONS':
      return sessionRanges(input.sessionIds);
  }
}

// Copies each session's time when saved; later edits to the session do not move the range.
async function sessionRanges(sessionIds: number[]): Promise<TimeRange[]> {
  const sessions = await prisma.examSession.findMany({
    where: { id: { in: sessionIds } },
    orderBy: [{ date: 'asc' }, { startMin: 'asc' }],
  });
  const foundIds = new Set(sessions.map((session) => session.id));
  const missing = sessionIds.filter((id) => !foundIds.has(id));
  if (missing.length > 0) {
    throw badRequest(`Session(s) not found: ${missing.join(', ')}`, { missingSessionIds: missing });
  }
  return sessions.map(({ date, startMin, endMin }) => ({ date, startMin, endMin }));
}
