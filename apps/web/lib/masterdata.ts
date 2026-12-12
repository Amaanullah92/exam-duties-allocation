// Types and pure helpers for the master data screens (staff, unavailability, rooms, sessions).
// Forms keep every value as text, with the same field names as the API body, so a 400 detail's
// path points straight at the right input. The API does all validation; these helpers only
// convert text to the JSON the API expects.
import { errorMessage, fieldErrors } from './api';
import { formatDate, formatTime, formatTimeRange } from './time';

/** Room types, in the order shown in the type picker. */
export const ROOM_TYPES = ['CLASSROOM', 'LAB', 'SYNDICATE'] as const;

/** One of CLASSROOM, LAB, SYNDICATE. */
export type RoomType = (typeof ROOM_TYPES)[number];

/** Readable names for room types. */
export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  CLASSROOM: 'Classroom',
  LAB: 'Lab',
  SYNDICATE: 'Syndicate',
};

/** A staff member from GET /staff. */
export type StaffMember = {
  id: number;
  code: string;
  name: string;
  designation: string;
  department: string;
  maxDuties: number;
  maxPerDay: number;
  active: boolean;
  email: string;
};

/** One unavailability range from GET /staff/:id/unavailability. */
export type Unavailability = {
  id: number;
  staffId: number;
  date: string;
  startMin: number;
  endMin: number;
  note: string | null;
};

/** A room from GET /rooms; defaultRequired comes from its type. */
export type Room = {
  id: number;
  name: string;
  type: RoomType;
  capacity: number | null;
  defaultRequired: number;
};

/** A room inside a session; required is already resolved by the API. */
export type SessionRoom = {
  id: number;
  sessionId: number;
  roomId: number;
  courseCode: string;
  courseTitle: string;
  requiredOverride: number | null;
  required: number;
  room: { id: number; name: string; type: RoomType };
};

/** An exam session from GET /sessions, with its rooms. */
export type ExamSession = {
  id: number;
  date: string;
  startMin: number;
  endMin: number;
  label: string | null;
  standbyCount: number;
  sessionRooms: SessionRoom[];
};

// ---------- Text to JSON ----------

/** "09:30" → 570. Returns null for anything that is not HH:MM between 00:00 and 23:59. */
export function parseTime(text: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * A time input's value as minutes. Text that is not a time is sent unchanged, so the API's own
 * message ("Start time must be a number of minutes") is the one the user sees.
 */
export function toMinutesField(text: string): number | string {
  return parseTime(text) ?? text;
}

/** "8" → 8. Anything else (including "") is sent unchanged so the API explains what is wrong. */
export function toNumberField(text: string): number | string {
  const trimmed = text.trim();
  return trimmed !== '' && Number.isFinite(Number(trimmed)) ? Number(trimmed) : trimmed;
}

/** Like toNumberField, but an empty box means "no value" and is sent as null to clear it. */
export function toOptionalNumberField(text: string): number | string | null {
  return text.trim() === '' ? null : toNumberField(text);
}

// ---------- Staff ----------

/** Which staff the list shows. "all" sends no filter. */
export type ActiveFilter = 'all' | 'active' | 'inactive';

/** GET path for the staff list, e.g. /staff?search=ali&active=true. */
export function staffListPath(search: string, filter: ActiveFilter): string {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (filter !== 'all') params.set('active', String(filter === 'active'));
  const query = params.toString();
  return query ? `/staff?${query}` : '/staff';
}

/** The staff form's text values. */
export type StaffForm = {
  code: string;
  name: string;
  designation: string;
  department: string;
  email: string;
  password: string;
  maxDuties: string;
  maxPerDay: string;
};

/** Field names of the staff form, used to place API errors. */
export const STAFF_FIELDS = [
  'code',
  'name',
  'designation',
  'department',
  'email',
  'password',
  'maxDuties',
  'maxPerDay',
] as const;

/** Starting values: the member's current data, or blanks with the FR-03 defaults 8 and 2 shown. */
export function staffFormFrom(member: StaffMember | null): StaffForm {
  return {
    code: member?.code ?? '',
    name: member?.name ?? '',
    designation: member?.designation ?? '',
    department: member?.department ?? '',
    email: member?.email ?? '',
    password: '',
    maxDuties: String(member?.maxDuties ?? 8),
    maxPerDay: String(member?.maxPerDay ?? 2),
  };
}

/** Body for POST /staff (with the initial password) or PATCH /staff/:id (without it). */
export function staffBody(form: StaffForm, isCreate: boolean): Record<string, unknown> {
  const body: Record<string, unknown> = {
    code: form.code,
    name: form.name,
    designation: form.designation,
    department: form.department,
    email: form.email,
    maxDuties: toNumberField(form.maxDuties),
    maxPerDay: toNumberField(form.maxPerDay),
  };
  if (isCreate) body.password = form.password;
  return body;
}

// ---------- Unavailability ----------

/** The three ways to enter unavailability. */
export type UnavailabilityMode = 'WHOLE_DAY' | 'SESSIONS' | 'RANGE';

/** The unavailability form's values. sessionIds holds the ticked sessions. */
export type UnavailabilityForm = {
  mode: UnavailabilityMode;
  date: string;
  sessionIds: number[];
  startMin: string;
  endMin: string;
  note: string;
};

/** Field names of the unavailability form, used to place API errors. */
export const UNAVAILABILITY_FIELDS = ['date', 'sessionIds', 'startMin', 'endMin', 'note'] as const;

/** An empty unavailability form in whole-day mode. */
export function emptyUnavailabilityForm(): UnavailabilityForm {
  return { mode: 'WHOLE_DAY', date: '', sessionIds: [], startMin: '', endMin: '', note: '' };
}

/** Body for POST /staff/:id/unavailability: only the fields of the chosen mode, plus a note if given. */
export function unavailabilityBody(form: UnavailabilityForm): Record<string, unknown> {
  const note = form.note.trim() ? { note: form.note } : {};
  if (form.mode === 'WHOLE_DAY') return { mode: form.mode, date: form.date, ...note };
  if (form.mode === 'SESSIONS') return { mode: form.mode, sessionIds: form.sessionIds, ...note };
  return {
    mode: form.mode,
    date: form.date,
    startMin: toMinutesField(form.startMin),
    endMin: toMinutesField(form.endMin),
    ...note,
  };
}

/** "Whole day" for 00:00–24:00, otherwise the time range. */
export function unavailabilityTimeText(range: Pick<Unavailability, 'startMin' | 'endMin'>): string {
  return range.startMin === 0 && range.endMin === 1440
    ? 'Whole day'
    : formatTimeRange(range.startMin, range.endMin);
}

// ---------- Rooms ----------

/** The room form's text values. */
export type RoomForm = { name: string; type: string; capacity: string };

/** Field names of the room form, used to place API errors. */
export const ROOM_FIELDS = ['name', 'type', 'capacity'] as const;

/** Starting values: the room's current data, or a blank classroom. */
export function roomFormFrom(room: Room | null): RoomForm {
  return {
    name: room?.name ?? '',
    type: room?.type ?? 'CLASSROOM',
    capacity: room?.capacity == null ? '' : String(room.capacity),
  };
}

/** Body for POST /rooms or PATCH /rooms/:id. An empty capacity is sent as null, which clears it. */
export function roomBody(form: RoomForm): Record<string, unknown> {
  return { name: form.name, type: form.type, capacity: toOptionalNumberField(form.capacity) };
}

// ---------- Sessions and session rooms ----------

/** The session form's values; times are HH:MM text from time inputs. */
export type SessionForm = {
  date: string;
  startMin: string;
  endMin: string;
  label: string;
  standbyCount: string;
};

/** Field names of the session form, used to place API errors. */
export const SESSION_FIELDS = ['date', 'startMin', 'endMin', 'label', 'standbyCount'] as const;

/** Starting values: the session's current data, or blanks with the FR-13 default standby of 1. */
export function sessionFormFrom(session: ExamSession | null): SessionForm {
  return {
    date: session?.date ?? '',
    startMin: session ? formatTime(session.startMin) : '',
    endMin: session ? formatTime(session.endMin) : '',
    label: session?.label ?? '',
    standbyCount: String(session?.standbyCount ?? 1),
  };
}

/** Body for POST /sessions or PATCH /sessions/:id. An empty label is sent as null, which clears it. */
export function sessionBody(form: SessionForm): Record<string, unknown> {
  return {
    date: form.date,
    startMin: toMinutesField(form.startMin),
    endMin: toMinutesField(form.endMin),
    label: form.label.trim() === '' ? null : form.label,
    standbyCount: toNumberField(form.standbyCount),
  };
}

/** The session room form's text values. */
export type SessionRoomForm = {
  roomId: string;
  courseCode: string;
  courseTitle: string;
  requiredOverride: string;
};

/** Field names of the session room form, used to place API errors. */
export const SESSION_ROOM_FIELDS = [
  'roomId',
  'courseCode',
  'courseTitle',
  'requiredOverride',
] as const;

/** Starting values: the session room's current data, or blanks (no override). */
export function sessionRoomFormFrom(sessionRoom: SessionRoom | null): SessionRoomForm {
  return {
    roomId: sessionRoom ? String(sessionRoom.roomId) : '',
    courseCode: sessionRoom?.courseCode ?? '',
    courseTitle: sessionRoom?.courseTitle ?? '',
    requiredOverride:
      sessionRoom?.requiredOverride == null ? '' : String(sessionRoom.requiredOverride),
  };
}

/** Body for POST or PATCH of a session room. An empty override is null: use the room type default. */
export function sessionRoomBody(form: SessionRoomForm): Record<string, unknown> {
  return {
    roomId: toNumberField(form.roomId),
    courseCode: form.courseCode,
    courseTitle: form.courseTitle,
    requiredOverride: toOptionalNumberField(form.requiredOverride),
  };
}

/** Sessions under one date heading. */
export type SessionDay = { date: string; sessions: ExamSession[] };

/** Groups sessions by date, keeping the API's order (date, then start time). */
export function groupSessionsByDate(sessions: ExamSession[]): SessionDay[] {
  const days: SessionDay[] = [];
  for (const session of sessions) {
    const last = days[days.length - 1];
    if (last && last.date === session.date) last.sessions.push(session);
    else days.push({ date: session.date, sessions: [session] });
  }
  return days;
}

/** "Mon 11 Jan 2027 · 09:00–11:00 · Midterm A" (label only when set). */
export function sessionTitle(session: Pick<ExamSession, 'date' | 'startMin' | 'endMin' | 'label'>) {
  const parts = [formatDate(session.date), formatTimeRange(session.startMin, session.endMin)];
  if (session.label) parts.push(session.label);
  return parts.join(' · ');
}

/** "3 (override)" or "2 (Lab default)". The number itself always comes from the API. */
export function requiredText(sessionRoom: SessionRoom): string {
  const source =
    sessionRoom.requiredOverride === null
      ? `${ROOM_TYPE_LABELS[sessionRoom.room.type]} default`
      : 'override';
  return `${sessionRoom.required} (${source})`;
}

// ---------- Errors ----------

/** Where an API error is shown: messages under fields, and the rest in one alert. */
export type SplitError = { fields: Record<string, string>; alert: string | null };

/** The same errors minus one field's message; returns the same object when there is nothing to remove. */
export function withoutFieldError(errors: SplitError, field: string): SplitError {
  if (!(field in errors.fields)) return errors;
  const fields = { ...errors.fields };
  delete fields[field];
  return { ...errors, fields };
}

/**
 * Splits an error for a form. 400 details whose path starts with a form field go under that
 * field ("sessionIds.0" belongs to sessionIds). Everything else (409, 404, a 400 without
 * matching details, network errors) becomes the alert text.
 */
export function splitApiError(error: unknown, formFields: readonly string[]): SplitError {
  const fields: Record<string, string> = {};
  const leftOver: string[] = [];
  for (const [path, message] of Object.entries(fieldErrors(error))) {
    const field = path.split('.')[0];
    if (formFields.includes(field)) fields[field] ??= message;
    else leftOver.push(message);
  }
  const placedSome = Object.keys(fields).length > 0;
  if (leftOver.length > 0) return { fields, alert: leftOver.join(' ') };
  if (placedSome) return { fields, alert: null };
  // Nothing matched a field, so the API's main message is the clearest thing to show.
  return { fields, alert: errorMessage(error) };
}
