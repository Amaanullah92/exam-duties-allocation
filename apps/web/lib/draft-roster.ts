// Shapes of the draft roster API responses, and pure helpers that turn them into what the
// draft screen draws: the grid (sessions from master data, people from the draft, open seats
// from vacancies), the summary numbers, and the request for a chosen slot.
import type { Reason, ReasonCode } from './reasons';

// ---------- API response shapes ----------

/** Code and name of a staff member. */
export type StaffRef = { id: number; code: string; name: string };

/** A session as the draft endpoints describe it. */
export type SessionView = { id: number; date: string; startMin: number; endMin: number };

/** A session room as the draft endpoints describe it. */
export type SessionRoomView = {
  id: number;
  room: { id: number; name: string };
  courseCode: string;
  courseTitle: string;
};

/** One draft assignment with names filled in. */
export type AssignmentView = {
  id: number;
  kind: 'PRIMARY' | 'STANDBY';
  source: 'AUTO' | 'MANUAL';
  staff: StaffRef;
  session: SessionView;
  sessionRoom: SessionRoomView | null;
};

/** Duty count and hours of one staff member. */
export type WorkloadRow = StaffRef & { active: boolean; duties: number; hours: number };

/** A draft row that breaks a rule now, with every reason. */
export type ConflictRow = { assignment: AssignmentView; reasons: Reason[] };

/** GET /rosters/draft (null when there is no draft). */
export type DraftResponse = {
  version: { id: number; versionNo: number; status: 'DRAFT' | 'PUBLISHED'; createdAt: string };
  assignments: AssignmentView[];
  workload: WorkloadRow[];
  conflicts: ConflictRow[];
};

/** A staff member who can take a slot, in the engine's suggestion order. */
export type CandidateView = { staff: StaffRef; isStandby: boolean; hours: number; duties: number };

/** A staff member who cannot take a slot, with every reason. */
export type StaffReasonsView = { staff: StaffRef; reasons: Reason[] };

/** Fields shared by open seats and open standby positions. */
type VacancyOptions = {
  session: SessionView;
  filled: number;
  candidates: CandidateView[];
  reasonsByStaff?: StaffReasonsView[];
  reasonCounts?: Record<ReasonCode, number>;
};

/** A session room with at least one open seat. */
export type SeatVacancy = VacancyOptions & {
  sessionRoom: SessionRoomView;
  required: number;
  openSeatNos: number[];
};

/** A session with at least one open standby position. */
export type StandbyVacancy = VacancyOptions & { standbyCount: number; openPositionNos: number[] };

/** GET /rosters/draft/vacancies. */
export type VacanciesResponse = {
  versionId: number;
  seats: SeatVacancy[];
  standby: StandbyVacancy[];
};

/** GET /rosters/draft/candidates. */
export type CandidatesResponse = { eligible: CandidateView[]; ineligible: StaffReasonsView[] };

/** POST /rosters/draft/generate. */
export type GenerateResponse = {
  versionId: number;
  versionNo: number;
  mode: 'fill' | 'reset';
  counts: { created: number; kept: number; removed: number };
  vacancies: unknown[];
  standbyShortfalls: unknown[];
};

/** A session room from GET /sessions, with the real required count. */
export type SessionRoomResponse = {
  id: number;
  sessionId: number;
  courseCode: string;
  courseTitle: string;
  required: number;
  room: { id: number; name: string; type: string };
};

/** A session from GET /sessions with its rooms and standby pool size. */
export type SessionResponse = {
  id: number;
  date: string;
  startMin: number;
  endMin: number;
  label: string | null;
  standbyCount: number;
  sessionRooms: SessionRoomResponse[];
};

// ---------- Grid ----------

/** One session room in the grid: who is in it and which seat numbers are still open. */
export type RoomRow = {
  sessionRoom: SessionRoomResponse;
  assigned: AssignmentView[];
  openSeatNos: number[];
  overRequired: boolean;
};

/** The standby pool of one session. */
export type StandbyRow = {
  sessionId: number;
  standbyCount: number;
  assigned: AssignmentView[];
  openPositionNos: number[];
  overCount: boolean;
};

/** One exam session with its rooms and standby row. */
export type SessionBlock = { session: SessionResponse; rooms: RoomRow[]; standby: StandbyRow };

/** All sessions of one date. */
export type DateGroup = { date: string; sessions: SessionBlock[] };

/** The whole grid, plus any draft rows whose session or room is missing from master data. */
export type RosterGrid = { dates: DateGroup[]; unplaced: AssignmentView[] };

/**
 * Builds the grid. Sessions, rooms, required counts and standby pool sizes come only from
 * master data; draft rows are placed into them and open seats are taken from vacancies.
 */
export function buildRosterGrid(
  sessions: SessionResponse[],
  draft: DraftResponse,
  vacancies: VacanciesResponse,
): RosterGrid {
  const primaryByRoom = groupBy(
    draft.assignments.filter((a) => a.kind === 'PRIMARY' && a.sessionRoom),
    (a) => a.sessionRoom!.id,
  );
  const standbyBySession = groupBy(
    draft.assignments.filter((a) => a.kind === 'STANDBY'),
    (a) => a.session.id,
  );
  const openSeats = new Map(vacancies.seats.map((v) => [v.sessionRoom.id, v.openSeatNos]));
  const openStandby = new Map(vacancies.standby.map((v) => [v.session.id, v.openPositionNos]));

  const placed = new Set<number>();
  const ordered = [...sessions].sort(
    (a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin || a.id - b.id,
  );
  const blocks = ordered.map((session): SessionBlock => {
    const rooms = session.sessionRooms.map((sessionRoom): RoomRow => {
      const assigned = sortByCode(primaryByRoom.get(sessionRoom.id) ?? []);
      assigned.forEach((a) => placed.add(a.id));
      return {
        sessionRoom,
        assigned,
        openSeatNos: openSeats.get(sessionRoom.id) ?? [],
        overRequired: assigned.length > sessionRoom.required,
      };
    });
    const standbyAssigned = sortByCode(standbyBySession.get(session.id) ?? []);
    standbyAssigned.forEach((a) => placed.add(a.id));
    return {
      session,
      rooms,
      standby: {
        sessionId: session.id,
        standbyCount: session.standbyCount,
        assigned: standbyAssigned,
        openPositionNos: openStandby.get(session.id) ?? [],
        overCount: standbyAssigned.length > session.standbyCount,
      },
    };
  });

  return {
    dates: groupByDate(blocks),
    unplaced: draft.assignments.filter((a) => !placed.has(a.id)),
  };
}

/** The four numbers on the summary cards. */
export type RosterSummary = {
  assignedSeats: number;
  openSeats: number;
  openStandby: number;
  conflicts: number;
};

/** Counts assigned seats, open seats, open standby positions and conflicts. */
export function rosterSummary(draft: DraftResponse, vacancies: VacanciesResponse): RosterSummary {
  return {
    assignedSeats: draft.assignments.filter((a) => a.kind === 'PRIMARY').length,
    openSeats: vacancies.seats.reduce((sum, v) => sum + v.openSeatNos.length, 0),
    openStandby: vacancies.standby.reduce((sum, v) => sum + v.openPositionNos.length, 0),
    conflicts: draft.conflicts.length,
  };
}

// ---------- Slot requests ----------

/** The slot the candidate panel is filling: a room seat or a standby position. */
export type Slot =
  | { kind: 'PRIMARY'; sessionRoomId: number; title: string }
  | { kind: 'STANDBY'; sessionId: number; title: string };

/** What the candidate panel is for: filling an open slot, or replacing someone in it. */
export type PanelTarget = { slot: Slot; replacing: AssignmentView | null };

/** The slot an existing assignment sits in, e.g. for Replace. */
export function slotOf(assignment: AssignmentView, title: string): Slot {
  return assignment.kind === 'PRIMARY' && assignment.sessionRoom
    ? { kind: 'PRIMARY', sessionRoomId: assignment.sessionRoom.id, title }
    : { kind: 'STANDBY', sessionId: assignment.session.id, title };
}

/** The GET /rosters/draft/candidates path for a panel target. */
export function candidatesPath({ slot, replacing }: PanelTarget): string {
  const params = new URLSearchParams({ kind: slot.kind });
  if (slot.kind === 'PRIMARY') params.set('sessionRoomId', String(slot.sessionRoomId));
  else params.set('sessionId', String(slot.sessionId));
  if (replacing) params.set('replacingAssignmentId', String(replacing.id));
  return `/rosters/draft/candidates?${params.toString()}`;
}

/** The POST /rosters/draft/assignments body that puts a staff member into a slot. */
export function addBody(slot: Slot, staffId: number) {
  return slot.kind === 'PRIMARY'
    ? { kind: 'PRIMARY' as const, sessionRoomId: slot.sessionRoomId, staffId }
    : { kind: 'STANDBY' as const, sessionId: slot.sessionId, staffId };
}

// ---------- Small helpers ----------

function groupBy<T>(items: T[], key: (item: T) => number): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const item of items) {
    const list = map.get(key(item));
    if (list) list.push(item);
    else map.set(key(item), [item]);
  }
  return map;
}

/** Orders staff codes exactly like the API does (plain string order), so lists never disagree. */
export function compareCodes(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function sortByCode(rows: AssignmentView[]): AssignmentView[] {
  return [...rows].sort((a, b) => compareCodes(a.staff.code, b.staff.code));
}

// Blocks are already in date order, so consecutive blocks of one date form one group.
function groupByDate(blocks: SessionBlock[]): DateGroup[] {
  const groups: DateGroup[] = [];
  for (const block of blocks) {
    const last = groups[groups.length - 1];
    if (last && last.date === block.session.date) last.sessions.push(block);
    else groups.push({ date: block.session.date, sessions: [block] });
  }
  return groups;
}
