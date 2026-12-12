// Draft grid helper tests: structure from master data, people from the draft, open seats from
// vacancies, the summary numbers and the slot requests.
import {
  addBody,
  buildRosterGrid,
  candidatesPath,
  compareCodes,
  rosterSummary,
  slotOf,
  type AssignmentView,
  type DraftResponse,
  type SessionResponse,
  type SessionRoomResponse,
  type VacanciesResponse,
} from '../draft-roster';

function room(id: number, sessionId: number, name: string, required: number): SessionRoomResponse {
  return {
    id,
    sessionId,
    courseCode: `CSC-${id}`,
    courseTitle: `Course ${id}`,
    required,
    room: { id: id * 10, name, type: required === 1 ? 'CLASSROOM' : 'LAB' },
  };
}

function session(
  id: number,
  date: string,
  startMin: number,
  rooms: SessionRoomResponse[],
  standbyCount = 1,
): SessionResponse {
  return {
    id,
    date,
    startMin,
    endMin: startMin + 120,
    label: null,
    standbyCount,
    sessionRooms: rooms,
  };
}

function primary(
  id: number,
  code: string,
  s: SessionResponse,
  r: SessionRoomResponse,
): AssignmentView {
  return {
    id,
    kind: 'PRIMARY',
    source: 'AUTO',
    staff: { id, code, name: `Teacher ${code}` },
    session: { id: s.id, date: s.date, startMin: s.startMin, endMin: s.endMin },
    sessionRoom: { id: r.id, room: r.room, courseCode: r.courseCode, courseTitle: r.courseTitle },
  };
}

function standby(id: number, code: string, s: SessionResponse): AssignmentView {
  return { ...primary(id, code, s, s.sessionRooms[0]), kind: 'STANDBY', sessionRoom: null };
}

function draftOf(assignments: AssignmentView[]): DraftResponse {
  return {
    version: { id: 1, versionNo: 1, status: 'DRAFT', createdAt: '2026-12-12T00:00:00.000Z' },
    assignments,
    workload: [],
    conflicts: [],
  };
}

const noVacancies: VacanciesResponse = { versionId: 1, seats: [], standby: [] };

// Session 1 on 11 Jan: room A (needs 1) and lab B (needs 2). Session 2 on 12 Jan: room C.
const roomA = room(1, 1, 'A-101', 1);
const labB = room(2, 1, 'Lab B', 2);
const roomC = room(3, 2, 'C-201', 1);
const s1 = session(1, '2027-01-11', 540, [roomA, labB]);
const s2 = session(2, '2027-01-12', 540, [roomC], 0);
const s3 = session(3, '2027-01-11', 840, []);

describe('buildRosterGrid', () => {
  it('shows every session room from master data, even with nobody in it', () => {
    const vacancies: VacanciesResponse = {
      versionId: 1,
      seats: [
        {
          session: s1,
          sessionRoom: { id: 2, room: labB.room, courseCode: '', courseTitle: '' },
          required: 2,
          filled: 0,
          openSeatNos: [1, 2],
          candidates: [],
        },
      ],
      standby: [],
    };
    const grid = buildRosterGrid([s1], draftOf([]), vacancies);
    const rooms = grid.dates[0].sessions[0].rooms;

    expect(rooms.map((r) => r.sessionRoom.room.name)).toEqual(['A-101', 'Lab B']);
    expect(rooms[1].sessionRoom.required).toBe(2);
    expect(rooms[1].assigned).toEqual([]);
    expect(rooms[1].openSeatNos).toEqual([1, 2]);
  });

  it('takes required from master data, not from the number of people', () => {
    const grid = buildRosterGrid([s1], draftOf([primary(10, 'T-001', s1, labB)]), noVacancies);
    const lab = grid.dates[0].sessions[0].rooms[1];

    expect(lab.sessionRoom.required).toBe(2);
    expect(lab.assigned.map((a) => a.staff.code)).toEqual(['T-001']);
    expect(lab.overRequired).toBe(false);
  });

  it('marks a full room as not over required and with no open seats', () => {
    const grid = buildRosterGrid([s1], draftOf([primary(10, 'T-001', s1, roomA)]), noVacancies);
    const a = grid.dates[0].sessions[0].rooms[0];

    expect(a.assigned).toHaveLength(1);
    expect(a.openSeatNos).toEqual([]);
    expect(a.overRequired).toBe(false);
  });

  it('flags a room with more people than required', () => {
    const draft = draftOf([primary(11, 'T-002', s1, roomA), primary(10, 'T-001', s1, roomA)]);
    const a = buildRosterGrid([s1], draft, noVacancies).dates[0].sessions[0].rooms[0];

    expect(a.overRequired).toBe(true);
    // People inside a room are ordered by code.
    expect(a.assigned.map((x) => x.staff.code)).toEqual(['T-001', 'T-002']);
  });

  it('builds a standby row with open positions and with a filled position', () => {
    const vacancies: VacanciesResponse = {
      versionId: 1,
      seats: [],
      standby: [
        {
          session: s1,
          standbyCount: 1,
          filled: 0,
          openPositionNos: [1],
          candidates: [],
        },
      ],
    };
    const open = buildRosterGrid([s1], draftOf([]), vacancies).dates[0].sessions[0].standby;
    expect(open).toMatchObject({ standbyCount: 1, assigned: [], openPositionNos: [1] });

    const filled = buildRosterGrid([s1], draftOf([standby(20, 'T-005', s1)]), noVacancies).dates[0]
      .sessions[0].standby;
    expect(filled.assigned.map((a) => a.staff.code)).toEqual(['T-005']);
    expect(filled.openPositionNos).toEqual([]);
    expect(filled.overCount).toBe(false);
  });

  it('flags a standby pool with more people than its size', () => {
    const grid = buildRosterGrid([s2], draftOf([standby(20, 'T-005', s2)]), noVacancies);
    expect(grid.dates[0].sessions[0].standby.overCount).toBe(true);
  });

  it('groups sessions by date in time order', () => {
    const grid = buildRosterGrid([s2, s3, s1], draftOf([]), noVacancies);

    expect(grid.dates.map((d) => d.date)).toEqual(['2027-01-11', '2027-01-12']);
    expect(grid.dates[0].sessions.map((b) => b.session.id)).toEqual([1, 3]);
    expect(grid.dates[1].sessions.map((b) => b.session.id)).toEqual([2]);
  });

  it('lists draft rows whose session or room is missing from master data', () => {
    const orphan = primary(30, 'T-009', s2, roomC);
    const grid = buildRosterGrid(
      [s1],
      draftOf([primary(10, 'T-001', s1, roomA), orphan]),
      noVacancies,
    );

    expect(grid.unplaced).toEqual([orphan]);
  });
});

describe('rosterSummary', () => {
  it('counts assigned seats, open seats, open standby and conflicts', () => {
    const a = primary(10, 'T-001', s1, roomA);
    const draft: DraftResponse = {
      ...draftOf([a, standby(20, 'T-005', s2)]),
      conflicts: [{ assignment: a, reasons: [{ code: 'UNAVAILABLE', message: 'x' }] }],
    };
    const vacancies: VacanciesResponse = {
      versionId: 1,
      seats: [
        {
          session: s1,
          sessionRoom: { id: 2, room: labB.room, courseCode: '', courseTitle: '' },
          required: 2,
          filled: 0,
          openSeatNos: [1, 2],
          candidates: [],
        },
      ],
      standby: [{ session: s1, standbyCount: 1, filled: 0, openPositionNos: [1], candidates: [] }],
    };

    expect(rosterSummary(draft, vacancies)).toEqual({
      assignedSeats: 1,
      openSeats: 2,
      openStandby: 1,
      conflicts: 1,
    });
  });
});

describe('slot requests', () => {
  it('builds the candidates path for an open seat and for a replacement', () => {
    const seat = { kind: 'PRIMARY' as const, sessionRoomId: 2, title: 'Lab B' };
    expect(candidatesPath({ slot: seat, replacing: null })).toBe(
      '/rosters/draft/candidates?kind=PRIMARY&sessionRoomId=2',
    );

    const held = primary(10, 'T-001', s1, roomA);
    expect(candidatesPath({ slot: slotOf(held, 'A-101'), replacing: held })).toBe(
      '/rosters/draft/candidates?kind=PRIMARY&sessionRoomId=1&replacingAssignmentId=10',
    );
  });

  it('builds the standby candidates path from the session', () => {
    const held = standby(20, 'T-005', s1);
    expect(candidatesPath({ slot: slotOf(held, 'Standby'), replacing: null })).toBe(
      '/rosters/draft/candidates?kind=STANDBY&sessionId=1',
    );
  });

  it('builds the add body for a seat and for standby', () => {
    expect(addBody({ kind: 'PRIMARY', sessionRoomId: 2, title: '' }, 7)).toEqual({
      kind: 'PRIMARY',
      sessionRoomId: 2,
      staffId: 7,
    });
    expect(addBody({ kind: 'STANDBY', sessionId: 1, title: '' }, 7)).toEqual({
      kind: 'STANDBY',
      sessionId: 1,
      staffId: 7,
    });
  });
});

describe('compareCodes', () => {
  it('orders codes like the API (plain string order)', () => {
    expect(['T-010', 'T-002', 'A-100'].sort(compareCodes)).toEqual(['A-100', 'T-002', 'T-010']);
    expect(compareCodes('T-001', 'T-001')).toBe(0);
  });
});
