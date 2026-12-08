// Input and output types of the engine. Field names match the Prisma schema.

export type AssignmentKind = 'PRIMARY' | 'STANDBY';

export type ReasonCode = 'OVERLAP' | 'UNAVAILABLE' | 'MAX_TOTAL' | 'MAX_PER_DAY' | 'INACTIVE';

/** All reason codes, in the order checkEligibility reports them. */
export const REASON_CODES: readonly ReasonCode[] = [
  'INACTIVE',
  'UNAVAILABLE',
  'OVERLAP',
  'MAX_TOTAL',
  'MAX_PER_DAY',
];

/** A date (YYYY-MM-DD) plus start and end in minutes from midnight. */
export type TimeRange = { date: string; startMin: number; endMin: number };

export type StaffInput = {
  id: number;
  code: string;
  maxDuties: number;
  maxPerDay: number;
  active: boolean;
  unavailability: TimeRange[];
};

export type SessionInput = {
  id: number;
  date: string;
  startMin: number;
  endMin: number;
  standbyCount: number;
};

/** `required` is already resolved by the caller: requiredOverride ?? default for the room type. */
export type SessionRoomInput = { id: number; sessionId: number; required: number };

export type AssignmentInput = {
  staffId: number;
  sessionId: number;
  sessionRoomId: number | null;
  kind: AssignmentKind;
};

/** The slot a staff member is being checked for: a room seat (PRIMARY) or a session standby. */
export type Target = { sessionId: number; sessionRoomId: number | null; kind: AssignmentKind };

export type Reason = { code: ReasonCode; message: string };

export type EligibilityResult = { ok: boolean; reasons: Reason[] };

/** Sessions looked up by id. Build it once with indexSessions(). */
export type SessionIndex = ReadonlyMap<number, SessionInput>;

/** What checkEligibility needs to know about the roster around the target. */
export type EligibilityContext = {
  sessions: SessionIndex;
  assignments: readonly AssignmentInput[];
};

export type StaffLoad = { duties: number; hours: number; perDay: Record<string, number> };

export type StaffReasons = { staffId: number; reasons: Reason[] };

export type ReasonCounts = Record<ReasonCode, number>;

/** A primary seat nobody could fill, with why each active staff member was ineligible. */
export type Vacancy = {
  sessionRoomId: number;
  seatNo: number;
  reasonsByStaff: StaffReasons[];
  reasonCounts: ReasonCounts;
};

/** A standby position nobody could fill. Reported apart from vacancies. */
export type StandbyShortfall = {
  sessionId: number;
  positionNo: number;
  reasonsByStaff: StaffReasons[];
  reasonCounts: ReasonCounts;
};

export type AllocationInput = {
  staff: StaffInput[];
  sessions: SessionInput[];
  sessionRooms: SessionRoomInput[];
  existing: AssignmentInput[];
};

export type AllocationResult = {
  /** Only the assignments created by this run; existing ones are not repeated. */
  assignments: AssignmentInput[];
  vacancies: Vacancy[];
  standbyShortfalls: StandbyShortfall[];
};

export type ReplacementContext = EligibilityContext & { staff: readonly StaffInput[] };

export type Candidate = {
  staffId: number;
  code: string;
  isStandby: boolean;
  hours: number;
  duties: number;
};

export type StaffChange = {
  staffId: number;
  added: AssignmentInput[];
  removed: AssignmentInput[];
};
