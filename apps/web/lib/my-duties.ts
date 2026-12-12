// Types for the staff portal's /me responses and small display helpers for its screens.
import { formatTime } from './time';

/** One duty from GET /me/duties. Room and course are null for standby. */
export type MyDuty = {
  assignmentId: number;
  kind: 'PRIMARY' | 'STANDBY';
  source: string;
  date: string;
  startMin: number;
  endMin: number;
  room: string | null;
  courseCode: string | null;
  courseTitle: string | null;
};

/** GET /me/duties. `version` is null when nothing is published yet. */
export type MyDutiesResponse = {
  version: { id: number; versionNo: number; publishedAt: string | null } | null;
  duties: MyDuty[];
  totals: { duties: number; hours: number; standby: number };
  message: string | null;
};

/** One stored notification. `readAt` is null while unread. */
export type NotificationItem = {
  id: number;
  message: string;
  versionId: number | null;
  createdAt: string;
  readAt: string | null;
};

/** GET /me/notifications. */
export type NotificationsResponse = { items: NotificationItem[]; unreadCount: number };

/** The duties:revised socket event. */
export type DutiesRevisedEvent = { versionNo: number; message: string };

/** Badge text for a duty's kind. */
export function dutyKindLabel(kind: MyDuty['kind']): string {
  return kind === 'PRIMARY' ? 'Primary' : 'Standby';
}

/** Where the duty is: the room, or a note that standby is on call for the whole session. */
export function dutyPlace(duty: MyDuty): string {
  return duty.room ?? 'On call (any room)';
}

/** The course as "SEN-311 Software Construction", or a dash for standby. */
export function dutyCourse(duty: MyDuty): string {
  return duty.courseCode ? `${duty.courseCode} ${duty.courseTitle ?? ''}`.trim() : '—';
}

/** Splits an ISO timestamp into the stored date format and minutes, in the browser's local time. */
export function localDateAndTime(iso: string): { date: string; time: string } {
  const at = new Date(iso);
  const date = [
    at.getFullYear(),
    String(at.getMonth() + 1).padStart(2, '0'),
    String(at.getDate()).padStart(2, '0'),
  ].join('-');
  return { date, time: formatTime(at.getHours() * 60 + at.getMinutes()) };
}
