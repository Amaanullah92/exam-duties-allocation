// Small builders that keep engine tests short and readable.
import { indexSessions } from '../load';
import type {
  AssignmentInput,
  EligibilityContext,
  SessionInput,
  SessionRoomInput,
  StaffInput,
  Target,
  TimeRange,
} from '../types';

export const DAY1 = '2027-01-12';
export const DAY2 = '2027-01-13';
export const DAY3 = '2027-01-14';

/** Converts "HH:MM" to minutes from midnight. */
export function t(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** Active staff member with default limits (8 total, 2 per day) and code T-00<id>. */
export function staff(id: number, overrides: Partial<StaffInput> = {}): StaffInput {
  return {
    id,
    code: `T-${String(id).padStart(3, '0')}`,
    maxDuties: 8,
    maxPerDay: 2,
    active: true,
    unavailability: [],
    ...overrides,
  };
}

/** Exam session; standby count defaults to 0 so tests opt in to standby. */
export function session(
  id: number,
  date: string,
  start: string,
  end: string,
  standbyCount = 0,
): SessionInput {
  return { id, date, startMin: t(start), endMin: t(end), standbyCount };
}

export function room(id: number, sessionId: number, required = 1): SessionRoomInput {
  return { id, sessionId, required };
}

export function busy(date: string, start: string, end: string): TimeRange {
  return { date, startMin: t(start), endMin: t(end) };
}

export function primary(
  staffId: number,
  sessionId: number,
  sessionRoomId: number,
): AssignmentInput {
  return { staffId, sessionId, sessionRoomId, kind: 'PRIMARY' };
}

export function standby(staffId: number, sessionId: number): AssignmentInput {
  return { staffId, sessionId, sessionRoomId: null, kind: 'STANDBY' };
}

export function seat(sessionId: number, sessionRoomId: number): Target {
  return { sessionId, sessionRoomId, kind: 'PRIMARY' };
}

export function standbySlot(sessionId: number): Target {
  return { sessionId, sessionRoomId: null, kind: 'STANDBY' };
}

export function ctx(sessions: SessionInput[], assignments: AssignmentInput[]): EligibilityContext {
  return { sessions: indexSessions(sessions), assignments };
}
