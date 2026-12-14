// groupRoster: the roster views by staff, by date and by room (FR-10). Pure, no database.
import type { AssignmentView } from '../../allocation/roster-views';
import { groupRoster } from '../roster-view';

// Day 1 has a morning (09:00-12:00) and a midday (11:30-13:30) session; day 2 has one at 09:00-11:00.
const MORNING = { id: 1, date: '2027-01-11', startMin: 540, endMin: 720 };
const MIDDAY = { id: 2, date: '2027-01-11', startMin: 690, endMin: 810 };
const DAY2 = { id: 3, date: '2027-01-12', startMin: 540, endMin: 660 };

const roomA = { id: 1, name: 'Room 101' };
const lab = { id: 2, name: 'Lab 1' };

const person = (id: number) => ({ id, code: `T-00${id}`, name: `Teacher ${id}` });

function seat(
  id: number,
  staffId: number,
  session: typeof MORNING,
  sessionRoomId: number,
  room: typeof roomA,
): AssignmentView {
  return {
    id,
    kind: 'PRIMARY',
    source: 'AUTO',
    staff: person(staffId),
    session,
    sessionRoom: { id: sessionRoomId, room, courseCode: `CS-${sessionRoomId}`, courseTitle: 'X' },
  };
}

function standby(id: number, staffId: number, session: typeof MORNING): AssignmentView {
  return {
    id,
    kind: 'STANDBY',
    source: 'AUTO',
    staff: person(staffId),
    session,
    sessionRoom: null,
  };
}

// Given out of order on purpose: every view must sort it.
const roster: AssignmentView[] = [
  seat(6, 1, DAY2, 30, roomA),
  standby(4, 3, MORNING),
  seat(5, 2, MIDDAY, 20, roomA),
  seat(3, 3, MORNING, 11, lab),
  seat(2, 2, MORNING, 11, lab),
  seat(1, 1, MORNING, 10, roomA),
];

describe('groupRoster by staff', () => {
  it('lists people by code with duties in date and time order', () => {
    const view = groupRoster(roster, 'staff');

    expect(view.by).toBe('staff');
    if (view.by !== 'staff') return;
    expect(view.groups.map((g) => g.staff.code)).toEqual(['T-001', 'T-002', 'T-003']);
    expect(view.groups[0].duties.map((d) => d.assignmentId)).toEqual([1, 6]);
    expect(view.groups[1].duties.map((d) => d.session.id)).toEqual([1, 2]);
    expect(view.groups[0].duties[0]).toMatchObject({
      room: roomA,
      courseCode: 'CS-10',
      kind: 'PRIMARY',
    });
  });

  it('counts duties and hours from primary seats only; standby is counted apart (BR-09)', () => {
    const view = groupRoster(roster, 'staff');
    if (view.by !== 'staff') throw new Error('wrong view');

    // T-001: 3 h + 2 h. T-002: 3 h + 2 h. T-003: one 3 h seat plus a standby that does not count.
    expect(view.groups.map((g) => [g.dutyCount, g.hours, g.standbyCount])).toEqual([
      [2, 5, 0],
      [2, 5, 0],
      [1, 3, 1],
    ]);
    const standbyDuty = view.groups[2].duties.find((d) => d.kind === 'STANDBY');
    expect(standbyDuty).toMatchObject({ room: null, courseCode: null });
  });
});

describe('groupRoster by date', () => {
  it('orders dates, sessions by start time, rooms by name, and lists standby per session', () => {
    const view = groupRoster(roster, 'date');
    if (view.by !== 'date') throw new Error('wrong view');

    expect(view.groups.map((g) => g.date)).toEqual(['2027-01-11', '2027-01-12']);
    const [morning, midday] = view.groups[0].sessions;
    expect([morning.session.id, midday.session.id]).toEqual([1, 2]);
    // "Lab 1" sorts before "Room 101".
    expect(morning.rooms.map((r) => r.room.name)).toEqual(['Lab 1', 'Room 101']);
    expect(morning.rooms[0].staff.map((s) => s.code)).toEqual(['T-002', 'T-003']);
    expect(morning.standby.map((s) => s.code)).toEqual(['T-003']);
    expect(midday.standby).toEqual([]);
  });
});

describe('groupRoster by room', () => {
  it('orders rooms by name and their sessions by date and time; standby is listed apart', () => {
    const view = groupRoster(roster, 'room');
    if (view.by !== 'room') throw new Error('wrong view');

    expect(view.groups.map((g) => g.room.name)).toEqual(['Lab 1', 'Room 101']);
    expect(view.groups[1].slots.map((s) => [s.session.id, s.courseCode])).toEqual([
      [1, 'CS-10'],
      [2, 'CS-20'],
      [3, 'CS-30'],
    ]);
    expect(view.groups[0].slots[0].staff.map((s) => s.code)).toEqual(['T-002', 'T-003']);
    expect(view.standby).toEqual([{ session: MORNING, staff: [person(3)] }]);
  });
});

describe('groupRoster in general', () => {
  it('gives no groups for an empty roster', () => {
    expect(groupRoster([], 'staff')).toEqual({ by: 'staff', groups: [] });
    expect(groupRoster([], 'date')).toEqual({ by: 'date', groups: [] });
    expect(groupRoster([], 'room')).toEqual({ by: 'room', groups: [], standby: [] });
  });

  it('gives the same output for the same rows in any order', () => {
    const reversed = [...roster].reverse();
    for (const by of ['staff', 'date', 'room'] as const) {
      expect(groupRoster(reversed, by)).toEqual(groupRoster(roster, by));
    }
  });

  it('does not change the input list', () => {
    const copy = [...roster];
    groupRoster(roster, 'date');
    expect(roster).toEqual(copy);
  });
});
