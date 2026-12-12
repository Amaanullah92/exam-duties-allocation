// A staff member's stored notifications: list (unread first) and mark as read.
// Every query is filtered by the caller's staff id.
import type { Notification } from '../../generated/prisma/client';
import { notFound } from '../../core/errors';
import { prisma } from '../../core/prisma';

/** How many recent notifications the list returns. */
const LIST_LIMIT = 100;

/** One notification as the staff portal shows it. */
export type NotificationView = Pick<
  Notification,
  'id' | 'message' | 'versionId' | 'createdAt' | 'readAt'
>;

/** The caller's latest notifications, unread first and newest first within each group. */
export async function listMyNotifications(staffId: number) {
  const rows = await prisma.notification.findMany({
    where: { staffId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: LIST_LIMIT,
  });
  const items = unreadFirst(rows.map(toView));
  const unreadCount = await prisma.notification.count({ where: { staffId, readAt: null } });
  return { items, unreadCount };
}

/**
 * Marks one of the caller's notifications as read. Another person's id gets the same 404 as a
 * missing one, so ids of other staff reveal nothing. Marking twice keeps the first read time.
 */
export async function markRead(staffId: number, id: number): Promise<NotificationView> {
  const row = await prisma.notification.findFirst({ where: { id, staffId } });
  if (!row) {
    throw notFound('Notification not found');
  }
  if (row.readAt !== null) {
    return toView(row);
  }
  const updated = await prisma.notification.update({
    where: { id: row.id },
    data: { readAt: new Date() },
  });
  return toView(updated);
}

/** Marks all of the caller's unread notifications as read and says how many changed. */
export async function markAllRead(staffId: number) {
  const { count } = await prisma.notification.updateMany({
    where: { staffId, readAt: null },
    data: { readAt: new Date() },
  });
  return { updated: count };
}

/** Moves unread items to the top; the sort is stable, so each group keeps its order. */
export function unreadFirst<T extends { readAt: Date | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => Number(a.readAt !== null) - Number(b.readAt !== null));
}

function toView(row: Notification): NotificationView {
  return {
    id: row.id,
    message: row.message,
    versionId: row.versionId,
    createdAt: row.createdAt,
    readAt: row.readAt,
  };
}
