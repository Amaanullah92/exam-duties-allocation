// Shapes of the publishing API responses (versions, roster views, change log) and pure helpers for
// the publish button, the versions screens and the change log screen. Rules stay in the API; these
// helpers only decide what to show.
import { errorMessage, fieldErrors } from './api';
import type { AssignmentView, SessionResponse, SessionView, StaffRef } from './draft-roster';
import { pluralize } from './plural';
import { formatDate, formatTimeRange } from './time';

// ---------- API response shapes ----------

export type VersionStatus = 'DRAFT' | 'PUBLISHED';

/** A person as the API names them: staff name, or email for the coordinator account. */
export type Person = { id: number; name: string };

/** One row of GET /rosters. */
export type VersionRow = {
  id: number;
  versionNo: number;
  status: VersionStatus;
  basedOnId: number | null;
  createdAt: string;
  publishedAt: string | null;
  publishedBy: Person | null;
  assignmentCount: number;
  vacancyCount: number;
};

/** Totals frozen in a published version's snapshot. */
export type SnapshotCounts = {
  assignments: number;
  primary: number;
  standby: number;
  openSeats: number;
  openStandby: number;
};

/** The version part of GET /rosters/:id and /rosters/:id/view. */
export type VersionHeader = {
  id: number;
  versionNo: number;
  status: VersionStatus;
  basedOnId: number | null;
  createdAt: string;
  publishedAt: string | null;
};

/** GET /rosters/:id. `counts` is null for a draft, which is read live. */
export type VersionResponse = {
  version: VersionHeader;
  counts: SnapshotCounts | null;
  assignments: AssignmentView[];
};

/** POST /rosters/publish. */
export type PublishResponse = {
  version: VersionHeader;
  counts: SnapshotCounts;
  warning: { openSeats: number; openStandby: number } | null;
  changedStaffIds: number[];
};

type RoomRef = { id: number; name: string };

/** One duty in the by-staff view; `room` is null for a standby slot. */
export type StaffDuty = {
  assignmentId: number;
  kind: 'PRIMARY' | 'STANDBY';
  source: string;
  session: SessionView;
  room: RoomRef | null;
  courseCode: string | null;
  courseTitle: string | null;
};

export type StaffGroup = {
  staff: StaffRef;
  dutyCount: number;
  hours: number;
  standbyCount: number;
  duties: StaffDuty[];
};

export type RoomSeats = {
  sessionRoomId: number;
  room: RoomRef;
  courseCode: string;
  courseTitle: string;
  staff: StaffRef[];
};
export type DateGroup = {
  date: string;
  sessions: { session: SessionView; rooms: RoomSeats[]; standby: StaffRef[] }[];
};

export type RoomSlot = {
  sessionRoomId: number;
  session: SessionView;
  courseCode: string;
  courseTitle: string;
  staff: StaffRef[];
};
export type RoomGroup = { room: RoomRef; slots: RoomSlot[] };
export type StandbySlot = { session: SessionView; staff: StaffRef[] };

/** The three roster views, in tab order. */
export const ROSTER_VIEWS = ['staff', 'date', 'room'] as const;
export type RosterViewBy = (typeof ROSTER_VIEWS)[number];

export const VIEW_LABELS: Record<RosterViewBy, string> = {
  staff: 'By staff',
  date: 'By date',
  room: 'By room',
};

/** GET /rosters/:id/view?by=… */
export type RosterViewResponse = { version: VersionHeader; counts: SnapshotCounts | null } & (
  | { by: 'staff'; groups: StaffGroup[] }
  | { by: 'date'; groups: DateGroup[] }
  | { by: 'room'; groups: RoomGroup[]; standby: StandbySlot[] }
);

/** Every change log action, in the order the filter lists them. */
export const CHANGE_ACTIONS = [
  'DRAFT_CREATED',
  'ALLOCATION_GENERATED',
  'ASSIGNMENT_ADDED',
  'ASSIGNMENT_REPLACED',
  'ASSIGNMENT_REMOVED',
  'VERSION_PUBLISHED',
  'CANCELLATION_REQUESTED',
  'CANCELLATION_APPROVED',
  'CANCELLATION_REJECTED',
  'STANDBY_ACTIVATED',
] as const;
export type ChangeAction = (typeof CHANGE_ACTIONS)[number];

export const ACTION_LABELS: Record<ChangeAction, string> = {
  DRAFT_CREATED: 'Draft created',
  ALLOCATION_GENERATED: 'Allocation generated',
  ASSIGNMENT_ADDED: 'Assignment added',
  ASSIGNMENT_REPLACED: 'Assignment replaced',
  ASSIGNMENT_REMOVED: 'Assignment removed',
  VERSION_PUBLISHED: 'Version published',
  CANCELLATION_REQUESTED: 'Cancellation requested',
  CANCELLATION_APPROVED: 'Cancellation approved',
  CANCELLATION_REJECTED: 'Cancellation rejected',
  STANDBY_ACTIVATED: 'Standby activated',
};

/** One row of GET /changelog. `details` is whatever the writing module stored. */
export type ChangeLogItem = {
  id: number;
  at: string;
  action: ChangeAction;
  versionId: number | null;
  versionNo: number | null;
  actor: Person;
  details: unknown;
};

/** GET /changelog. */
export type ChangeLogPage = {
  items: ChangeLogItem[];
  page: number;
  pageSize: number;
  total: number;
};

// ---------- Versions ----------

/**
 * Whether Revise can run: nothing may be a draft, and something must be published.
 * Returns the reason when it cannot, for the button's tooltip.
 */
export function reviseState(versions: VersionRow[]): { ok: boolean; reason: string | null } {
  if (versions.some((v) => v.status === 'DRAFT')) {
    return { ok: false, reason: 'A draft already exists. Open it on the Draft roster page.' };
  }
  if (!versions.some((v) => v.status === 'PUBLISHED')) {
    return { ok: false, reason: 'Nothing is published yet, so there is nothing to revise.' };
  }
  return { ok: true, reason: null };
}

/** The confirm question for Publish, with open places as a warning (they never block, BR-06). */
export function publishPrompt(versionNo: number, openSeats: number, openStandby: number) {
  const question = `Publish version ${versionNo}? Staff will see this roster, and it cannot be changed afterwards.`;
  if (openSeats + openStandby === 0) return { question, warning: null };
  const parts = [];
  if (openSeats > 0) parts.push(pluralize(openSeats, 'open seat', 'open seats'));
  if (openStandby > 0) {
    parts.push(pluralize(openStandby, 'open standby position', 'open standby positions'));
  }
  const verb = openSeats + openStandby === 1 ? 'stays' : 'stay';
  return { question, warning: `${parts.join(' and ')} ${verb} unfilled in the published roster.` };
}

/** "Mon 14 Dec 2026, 15:42" in the viewer's local time. */
export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return `${formatDate(day)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "Mon 11 Jan 2027 09:00–12:00". */
export function formatSession(session: { date: string; startMin: number; endMin: number }) {
  return `${formatDate(session.date)} ${formatTimeRange(session.startMin, session.endMin)}`;
}

// ---------- Change log descriptions ----------

/** What describeChange needs to turn ids into names. Every map may be empty. */
export type ChangeLookups = {
  staff: Map<number, StaffRef>;
  versionNoById: Map<number, number>;
  sessions: Map<number, SessionResponse>;
};

/** Builds the lookups from GET /staff, GET /rosters and GET /sessions. */
export function buildLookups(
  staff: StaffRef[],
  versions: VersionRow[],
  sessions: SessionResponse[],
): ChangeLookups {
  return {
    staff: new Map(staff.map((s) => [s.id, s])),
    versionNoById: new Map(versions.map((v) => [v.id, v.versionNo])),
    sessions: new Map(sessions.map((s) => [s.id, s])),
  };
}

type Details = Record<string, unknown>;

/** A readable sentence for one change log row. Unknown or missing fields fall back gracefully. */
export function describeChange(item: ChangeLogItem, lookups: ChangeLookups): string {
  const d = (item.details && typeof item.details === 'object' ? item.details : {}) as Details;
  const who = (id: unknown) => staffName(id, lookups);
  const standbyNote = d.movedFromStandby ? ' (moved from standby)' : '';

  switch (item.action) {
    case 'DRAFT_CREATED': {
      const no = num(d.versionNo) ?? item.versionNo;
      const base = versionName(d.basedOnVersionId, lookups);
      if (!base) return `Created draft version ${no ?? '?'}.`;
      const copied = num(d.copied);
      const tail =
        copied === null ? '' : ` (${pluralize(copied, 'assignment', 'assignments')} copied)`;
      return `Created draft version ${no ?? '?'} from ${base}${tail}.`;
    }
    case 'ALLOCATION_GENERATED': {
      const added = `${num(d.created) ?? 0} added`;
      const first =
        d.mode === 'reset'
          ? `${num(d.removed) ?? 0} removed first, ${added}`
          : `${added}, ${num(d.kept) ?? 0} kept`;
      const open = num(d.vacancies) ?? 0;
      const short = num(d.standbyShortfalls) ?? 0;
      const tail =
        open + short === 0
          ? 'every place filled'
          : `${pluralize(open, 'seat', 'seats')} and ${pluralize(short, 'standby position', 'standby positions')} left open`;
      return `Generated (${d.mode === 'reset' ? 'reset' : 'fill'}): ${first}; ${tail}.`;
    }
    case 'ASSIGNMENT_ADDED': {
      const as = d.kind === 'STANDBY' ? 'on standby' : 'to a seat';
      return `Added ${who(d.staffId)} ${as}${slotText(d, lookups)}${standbyNote}.`;
    }
    case 'ASSIGNMENT_REPLACED':
      return `Replaced ${who(d.fromStaffId)} with ${who(d.toStaffId)}${standbyNote}.`;
    case 'ASSIGNMENT_REMOVED': {
      const from = d.kind === 'STANDBY' ? 'standby' : 'a seat';
      return `Removed ${who(d.staffId)} from ${from}${slotText(d, lookups)}.`;
    }
    case 'VERSION_PUBLISHED':
      return publishedText(item, d, lookups);
    default:
      return genericText(item.action, d, lookups);
  }
}

function publishedText(item: ChangeLogItem, d: Details, lookups: ChangeLookups): string {
  const no = num(d.versionNo) ?? item.versionNo;
  const base = versionName(d.basedOnVersionId, lookups);
  const head = `Published version ${no ?? '?'}${base ? ` (based on ${base})` : ''}`;
  const changed = Array.isArray(d.changedStaff) ? (d.changedStaff as Details[]) : [];
  if (!base) return `${head}.`;
  if (changed.length === 0) return `${head}; nobody's duties changed.`;
  const list = changed
    .map((c) => {
      const s = lookups.staff.get(num(c.staffId) ?? -1);
      const code = s?.code ?? `staff #${String(c.staffId)}`;
      return `${code} (+${num(c.added) ?? 0} −${num(c.removed) ?? 0})`;
    })
    .join(', ');
  return `${head}; duties changed for ${pluralize(changed.length, 'person', 'people')}: ${list}.`;
}

/** Cancellation and standby actions: written by the staff portal, so only common fields are used. */
function genericText(action: ChangeAction, d: Details, lookups: ChangeLookups): string {
  let text = ACTION_LABELS[action] ?? action;
  if (d.staffId !== undefined) text += ` for ${staffName(d.staffId, lookups)}`;
  if (typeof d.replacementStaffId === 'number') {
    text += `, replaced by ${staffName(d.replacementStaffId, lookups)}`;
  }
  if (typeof d.reason === 'string' && d.reason) text += `: “${d.reason}”`;
  return `${text}.`;
}

/** " in Room 101, Mon 11 Jan 2027 09:00–12:00", or "" when the session is unknown. */
function slotText(d: Details, lookups: ChangeLookups): string {
  const session = lookups.sessions.get(num(d.sessionId) ?? -1);
  if (!session) return '';
  const room = session.sessionRooms.find((r) => r.id === d.sessionRoomId);
  return ` (${room ? `${room.room.name}, ` : ''}${formatSession(session)})`;
}

function staffName(id: unknown, lookups: ChangeLookups): string {
  const s = lookups.staff.get(num(id) ?? -1);
  return s ? `${s.code} ${s.name}` : `staff #${String(id)}`;
}

function versionName(id: unknown, lookups: ChangeLookups): string | null {
  const versionId = num(id);
  if (versionId === null) return null;
  const no = lookups.versionNoById.get(versionId);
  return no === undefined ? `version id ${versionId}` : `version ${no}`;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// ---------- Change log filters ----------

/**
 * The change log filters as the form and the URL hold them (empty string means "any").
 * `pageSize` has no field on the form; it is kept from the URL (empty means the API's 20).
 */
export type ChangeLogFilters = {
  action: string;
  versionId: string;
  from: string;
  to: string;
  page: number;
  pageSize: string;
};

export const EMPTY_FILTERS: ChangeLogFilters = {
  action: '',
  versionId: '',
  from: '',
  to: '',
  page: 1,
  pageSize: '',
};

/** Reads the filters from the page URL; anything missing is "any", and a bad page is 1. */
export function filtersFromParams(params: { get(name: string): string | null }): ChangeLogFilters {
  const page = Number(params.get('page'));
  return {
    action: params.get('action') ?? '',
    versionId: params.get('versionId') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: params.get('pageSize') ?? '',
  };
}

/** The query string for the filters, used both for the page URL and the API call. Empty ones are left out. */
export function filtersToQuery(filters: ChangeLogFilters): string {
  const params = new URLSearchParams();
  if (filters.action) params.set('action', filters.action);
  if (filters.versionId) params.set('versionId', filters.versionId);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.page > 1) params.set('page', String(filters.page));
  // The API checks the size (1 to 100) and answers 400 with a message otherwise.
  if (filters.pageSize) params.set('pageSize', filters.pageSize);
  return params.toString();
}

/**
 * The message for a failed change log load. A 400 names the bad filter only in its details
 * (e.g. "The end date must be on or after the start date"), so those come first.
 */
export function filterErrorMessage(error: unknown): string {
  const details = Object.values(fieldErrors(error));
  return details.length > 0 ? details.join(' ') : errorMessage(error);
}

/** "Showing 21–40 of 57", or "No entries" when the page is empty. */
export function pageRangeText(page: number, pageSize: number, shown: number, total: number) {
  if (shown === 0) return 'No entries';
  const first = (page - 1) * pageSize + 1;
  return `Showing ${first}–${first + shown - 1} of ${total}`;
}
