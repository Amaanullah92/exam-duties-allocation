// The change log screen's data: filtered, paginated ChangeLog rows, newest first, with the actor's name.
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../core/prisma';
import type { ChangeLogQuery } from './publishing.schemas';
import { personView } from './versions.service';

/**
 * One page of the change log. Filters are optional: action, version and a date range.
 * Dates are whole days in the server's local time (TZ is set to Asia/Karachi).
 */
export async function listChangeLog(query: ChangeLogQuery) {
  const where = changeLogWhere(query);
  const [rows, total] = await Promise.all([
    prisma.changeLog.findMany({
      where,
      // The id breaks ties between rows written in the same millisecond.
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        actor: { select: { id: true, email: true, staff: { select: { name: true } } } },
        version: { select: { versionNo: true } },
      },
    }),
    prisma.changeLog.count({ where }),
  ]);

  return {
    items: rows.map((r) => ({
      id: r.id,
      at: r.at,
      action: r.action,
      versionId: r.versionId,
      versionNo: r.version?.versionNo ?? null,
      actor: personView(r.actor),
      details: r.details,
    })),
    page: query.page,
    pageSize: query.pageSize,
    total,
  };
}

/** Builds the Prisma filter. "to" covers that whole day, so it compares with the next midnight. */
export function changeLogWhere(query: ChangeLogQuery): Prisma.ChangeLogWhereInput {
  const where: Prisma.ChangeLogWhereInput = {};
  if (query.action) where.action = query.action;
  if (query.versionId) where.versionId = query.versionId;
  if (query.from || query.to) {
    where.at = {
      ...(query.from && { gte: startOfDay(query.from) }),
      ...(query.to && { lt: startOfNextDay(query.to) }),
    };
  }
  return where;
}

/** Local midnight at the start of a YYYY-MM-DD day. */
function startOfDay(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Local midnight at the start of the day after a YYYY-MM-DD day. */
function startOfNextDay(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  // The Date constructor rolls day 32 over into the next month, and Dec 32 into January.
  return new Date(year, month - 1, day + 1);
}
