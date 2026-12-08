// Time helpers: interval overlap and readable time formatting.
import type { TimeRange } from './types';

/**
 * True when two ranges share at least one minute on the same date.
 * Back-to-back ranges (one ends exactly when the other starts) do not overlap.
 */
export function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.date === b.date && a.startMin < b.endMin && b.startMin < a.endMin;
}

/** Formats minutes from midnight as HH:MM. */
export function formatTime(minutes: number): string {
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Formats a range as "2027-01-12 09:00-12:00" for reason messages. */
export function formatRange(range: TimeRange): string {
  return `${range.date} ${formatTime(range.startMin)}-${formatTime(range.endMin)}`;
}
