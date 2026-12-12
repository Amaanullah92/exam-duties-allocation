// Display helpers for the stored time format: a YYYY-MM-DD date plus minutes from midnight.

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Formats minutes from midnight as HH:MM, e.g. 570 → "09:30". */
export function formatTime(minutes: number): string {
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Formats a start and end as "09:00–12:00". */
export function formatTimeRange(startMin: number, endMin: number): string {
  return `${formatTime(startMin)}–${formatTime(endMin)}`;
}

/** Formats "2027-01-11" as "Mon 11 Jan 2027". Returns the input unchanged if it is not a date. */
export function formatDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  const [year, month, day] = match.slice(1).map(Number);
  // UTC is used only to find the weekday of the calendar date, so the local timezone never shifts it.
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday} ${day} ${MONTHS[month - 1]} ${year}`;
}

/** Formats duty hours as "6 h" or "1.5 h". */
export function formatHours(hours: number): string {
  return `${Math.round(hours * 100) / 100} h`;
}
