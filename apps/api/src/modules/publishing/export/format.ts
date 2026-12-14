// Text formats used in exported files: the stored date plus minutes from midnight, shown the
// same way as on the coordinator screens ("Mon 11 Jan 2027", "09:00–12:00", "7.5").

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Minutes from midnight as HH:MM, e.g. 570 gives "09:30". */
export function formatTime(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** A start and end as "09:00–12:00". */
export function formatTimeRange(startMin: number, endMin: number): string {
  return `${formatTime(startMin)}–${formatTime(endMin)}`;
}

/** "2027-01-11" as "Mon 11 Jan 2027"; anything that is not a date is returned unchanged. */
export function formatDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  const [year, month, day] = match.slice(1).map(Number);
  // UTC only finds the weekday of the calendar date, so the server timezone never shifts it.
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday} ${day} ${MONTHS[month - 1]} ${year}`;
}

/** A publish time in server local time (TZ=Asia/Karachi in Docker), e.g. "Mon 14 Dec 2026, 10:30". */
export function formatTimestamp(at: Date): string {
  const day = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  return `${formatDate(day)}, ${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/** Duty hours rounded to two decimals, e.g. 7.5. */
export function roundHours(hours: number): number {
  return Math.round(hours * 100) / 100;
}
