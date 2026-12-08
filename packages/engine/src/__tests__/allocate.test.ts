import { allocate } from '../allocate';
import { indexSessions, staffLoad } from '../load';
import type { AllocationInput, AssignmentInput, ReasonCounts } from '../types';
import { busy, DAY1, DAY2, DAY3, primary, room, session, staff, standby } from './fixtures';

function counts(partial: Partial<ReasonCounts>): ReasonCounts {
  return { INACTIVE: 0, UNAVAILABLE: 0, OVERLAP: 0, MAX_TOTAL: 0, MAX_PER_DAY: 0, ...partial };
}

function inRoom(assignments: AssignmentInput[], sessionRoomId: number): number[] {
  return assignments.filter((a) => a.sessionRoomId === sessionRoomId).map((a) => a.staffId);
}

describe('allocate', () => {
  it('V1: fills every seat and standby when there are enough staff', () => {
    const input: AllocationInput = {
      staff: [1, 2, 3, 4, 5, 6].map((id) => staff(id)),
      sessions: [session(1, DAY1, '09:00', '11:00', 1), session(2, DAY2, '09:00', '11:00', 1)],
      sessionRooms: [room(11, 1, 1), room(12, 1, 2), room(21, 2, 1)],
      existing: [],
    };
    const result = allocate(input);
    expect(result.vacancies).toEqual([]);
    expect(result.standbyShortfalls).toEqual([]);
    expect(inRoom(result.assignments, 11)).toHaveLength(1);
    expect(inRoom(result.assignments, 12)).toHaveLength(2);
    expect(inRoom(result.assignments, 21)).toHaveLength(1);
    expect(result.assignments.filter((a) => a.kind === 'STANDBY')).toHaveLength(2);
  });

  describe('V2: partially overlapping sessions (09:00-12:00 and 11:30-13:30)', () => {
    const sessions = [session(1, DAY1, '09:00', '12:00'), session(2, DAY1, '11:30', '13:30')];
    const sessionRooms = [room(11, 1), room(21, 2)];

    it('never gives one person both', () => {
      const result = allocate({
        staff: [staff(1), staff(2)],
        sessions,
        sessionRooms,
        existing: [],
      });
      expect(inRoom(result.assignments, 11)).toEqual([1]);
      expect(inRoom(result.assignments, 21)).toEqual([2]);
    });

    it('leaves the second seat vacant with OVERLAP when only one person exists', () => {
      const result = allocate({ staff: [staff(1)], sessions, sessionRooms, existing: [] });
      expect(result.assignments).toEqual([primary(1, 1, 11)]);
      expect(result.vacancies).toHaveLength(1);
      expect(result.vacancies[0].sessionRoomId).toBe(21);
      expect(result.vacancies[0].reasonCounts).toEqual(counts({ OVERLAP: 1 }));
    });
  });

  it('V3: never assigns unavailable staff and reports UNAVAILABLE', () => {
    const result = allocate({
      staff: [staff(1, { unavailability: [busy(DAY1, '00:00', '23:59')] }), staff(2)],
      sessions: [session(1, DAY1, '09:00', '11:00')],
      sessionRooms: [room(11, 1, 2)],
      existing: [],
    });
    expect(result.assignments).toEqual([primary(2, 1, 11)]);
    expect(result.vacancies).toHaveLength(1);
    const vacancy = result.vacancies[0];
    expect(vacancy.seatNo).toBe(2);
    expect(vacancy.reasonCounts).toEqual(counts({ UNAVAILABLE: 1, OVERLAP: 1 }));
    expect(vacancy.reasonsByStaff.map((r) => [r.staffId, r.reasons.map((x) => x.code)])).toEqual([
      [1, ['UNAVAILABLE']],
      [2, ['OVERLAP']],
    ]);
  });

  it('V4: lists every unfilled seat with seat numbers and reason counts', () => {
    const result = allocate({
      staff: [staff(1), staff(2)],
      sessions: [session(1, DAY1, '09:00', '11:00')],
      sessionRooms: [room(11, 1, 2), room(12, 1, 2)],
      existing: [],
    });
    expect(inRoom(result.assignments, 11)).toEqual([1, 2]);
    expect(result.vacancies.map((v) => [v.sessionRoomId, v.seatNo])).toEqual([
      [12, 1],
      [12, 2],
    ]);
    for (const v of result.vacancies) expect(v.reasonCounts).toEqual(counts({ OVERLAP: 2 }));
  });

  it('V5: never exceeds maxDuties or maxPerDay and reports both reasons', () => {
    const sessions = [
      session(1, DAY1, '09:00', '11:00'),
      session(2, DAY1, '13:00', '15:00'),
      session(3, DAY2, '09:00', '11:00'),
      session(4, DAY3, '09:00', '11:00'),
    ];
    const result = allocate({
      staff: [staff(1, { maxDuties: 2, maxPerDay: 1 })],
      sessions,
      sessionRooms: [room(11, 1), room(21, 2), room(31, 3), room(41, 4)],
      existing: [],
    });
    expect(result.assignments).toEqual([primary(1, 1, 11), primary(1, 3, 31)]);
    expect(result.vacancies.map((v) => [v.sessionRoomId, v.reasonCounts])).toEqual([
      [21, counts({ MAX_PER_DAY: 1 })],
      [41, counts({ MAX_TOTAL: 1 })],
    ]);
    const load = staffLoad(1, result.assignments, indexSessions(sessions));
    expect(load.duties).toBeLessThanOrEqual(2);
    for (const n of Object.values(load.perDay)) expect(n).toBeLessThanOrEqual(1);
  });

  describe('V6: workload balancing', () => {
    it('spreads equal-length duties evenly and breaks ties by staff code', () => {
      const sessions = [
        session(1, DAY1, '09:00', '11:00'),
        session(2, DAY1, '13:00', '15:00'),
        session(3, DAY2, '09:00', '11:00'),
        session(4, DAY2, '13:00', '15:00'),
      ];
      const result = allocate({
        staff: [staff(4), staff(3), staff(2), staff(1)],
        sessions,
        sessionRooms: [room(11, 1, 2), room(21, 2, 2), room(31, 3, 2), room(41, 4, 2)],
        existing: [],
      });
      expect(result.vacancies).toEqual([]);
      expect(inRoom(result.assignments, 11)).toEqual([1, 2]);
      const index = indexSessions(sessions);
      for (const id of [1, 2, 3, 4]) {
        expect(staffLoad(id, result.assignments, index)).toMatchObject({ duties: 2, hours: 4 });
      }
    });

    it('prefers fewer hours over fewer duties', () => {
      const sessions = [
        session(1, DAY1, '09:00', '12:00'), // 3h
        session(2, DAY1, '13:00', '14:00'), // 1h
        session(3, DAY2, '09:00', '10:00'), // 1h
        session(4, DAY3, '09:00', '11:00'),
      ];
      // Staff 1: 1 duty, 3h. Staff 2: 2 duties, 2h. Staff 2 has fewer hours, so wins.
      const result = allocate({
        staff: [staff(1), staff(2)],
        sessions,
        sessionRooms: [room(41, 4)],
        existing: [primary(1, 1, 11), primary(2, 2, 21), primary(2, 3, 31)],
      });
      expect(result.assignments).toEqual([primary(2, 4, 41)]);
    });
  });

  it('zero staff: every seat is a vacancy and every standby a shortfall', () => {
    const result = allocate({
      staff: [],
      sessions: [session(1, DAY1, '09:00', '11:00', 1)],
      sessionRooms: [room(11, 1, 2)],
      existing: [],
    });
    expect(result.assignments).toEqual([]);
    expect(result.vacancies).toEqual([
      { sessionRoomId: 11, seatNo: 1, reasonsByStaff: [], reasonCounts: counts({}) },
      { sessionRoomId: 11, seatNo: 2, reasonsByStaff: [], reasonCounts: counts({}) },
    ]);
    expect(result.standbyShortfalls).toEqual([
      { sessionId: 1, positionNo: 1, reasonsByStaff: [], reasonCounts: counts({}) },
    ]);
  });

  it('required 0: no assignment and no vacancy for that room', () => {
    const result = allocate({
      staff: [staff(1)],
      sessions: [session(1, DAY1, '09:00', '11:00')],
      sessionRooms: [room(11, 1, 0)],
      existing: [],
    });
    expect(result).toEqual({ assignments: [], vacancies: [], standbyShortfalls: [] });
  });

  describe('existing assignments (FR-06)', () => {
    const sessions = [session(1, DAY1, '09:00', '11:00'), session(2, DAY2, '09:00', '11:00')];

    it('keeps them, counts them toward seats and limits, and does not return them', () => {
      const result = allocate({
        staff: [staff(1, { maxDuties: 1 }), staff(2)],
        sessions,
        sessionRooms: [room(11, 1), room(21, 2)],
        existing: [primary(1, 1, 11)],
      });
      expect(result.assignments).toEqual([primary(2, 2, 21)]);
      expect(result.vacancies).toEqual([]);
    });

    it('adds nothing when a room already has more than required', () => {
      const result = allocate({
        staff: [staff(1), staff(2), staff(3)],
        sessions,
        sessionRooms: [room(11, 1, 1)],
        existing: [primary(1, 1, 11), primary(2, 1, 11)],
      });
      expect(result).toEqual({ assignments: [], vacancies: [], standbyShortfalls: [] });
    });

    it('counts existing standby toward standbyCount', () => {
      const result = allocate({
        staff: [staff(1), staff(2)],
        sessions: [session(1, DAY1, '09:00', '11:00', 1)],
        sessionRooms: [],
        existing: [standby(2, 1)],
      });
      expect(result.assignments).toEqual([]);
      expect(result.standbyShortfalls).toEqual([]);
    });
  });

  describe('standby (FR-13, BR-09)', () => {
    it('fills standby after primaries, with someone not on duty in that session', () => {
      const sessions = [session(1, DAY1, '09:00', '11:00', 1)];
      const result = allocate({
        staff: [staff(1), staff(2), staff(3)],
        sessions,
        sessionRooms: [room(11, 1)],
        existing: [],
      });
      expect(result.assignments).toEqual([primary(1, 1, 11), standby(2, 1)]);
      expect(staffLoad(2, result.assignments, indexSessions(sessions)).hours).toBe(0);
    });

    it('reports a shortfall, not a vacancy, when nobody can be on standby', () => {
      const result = allocate({
        staff: [staff(1)],
        sessions: [session(1, DAY1, '09:00', '11:00', 1)],
        sessionRooms: [room(11, 1)],
        existing: [],
      });
      expect(result.vacancies).toEqual([]);
      expect(result.standbyShortfalls).toHaveLength(1);
      expect(result.standbyShortfalls[0]).toMatchObject({
        sessionId: 1,
        positionNo: 1,
        reasonCounts: counts({ OVERLAP: 1 }),
      });
    });
  });

  it('never assigns inactive staff and leaves them out of vacancy reasons', () => {
    const result = allocate({
      staff: [staff(1, { active: false }), staff(2)],
      sessions: [session(1, DAY1, '09:00', '11:00')],
      sessionRooms: [room(11, 1, 2)],
      existing: [],
    });
    expect(result.assignments).toEqual([primary(2, 1, 11)]);
    expect(result.vacancies[0].reasonsByStaff.map((r) => r.staffId)).toEqual([2]);
    expect(result.vacancies[0].reasonCounts.INACTIVE).toBe(0);
  });

  it('throws when a session room points to an unknown session', () => {
    expect(() =>
      allocate({ staff: [staff(1)], sessions: [], sessionRooms: [room(11, 99)], existing: [] }),
    ).toThrow(/session 99/);
  });

  describe('determinism', () => {
    function buildInput(): AllocationInput {
      return {
        staff: [1, 2, 3, 4, 5].map((id) =>
          staff(id, id === 3 ? { unavailability: [busy(DAY1, '10:00', '10:30')] } : {}),
        ),
        sessions: [
          session(1, DAY1, '09:00', '12:00', 1),
          session(2, DAY1, '11:30', '13:30', 1),
          session(3, DAY2, '09:00', '11:00', 2),
        ],
        sessionRooms: [room(11, 1, 2), room(12, 1, 1), room(21, 2, 2), room(31, 3, 2)],
        existing: [primary(5, 3, 31)],
      };
    }

    it('gives the same output for the same input', () => {
      expect(allocate(buildInput())).toEqual(allocate(buildInput()));
    });

    it('gives the same output when input arrays are in a different order', () => {
      const shuffled = buildInput();
      shuffled.staff.reverse();
      shuffled.sessions.reverse();
      shuffled.sessionRooms.reverse();
      expect(allocate(shuffled)).toEqual(allocate(buildInput()));
    });
  });
});
