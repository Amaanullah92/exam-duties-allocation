// Display helpers of the staff portal.
import { dutyCourse, dutyKindLabel, dutyPlace, localDateAndTime, type MyDuty } from '../my-duties';

const seat: MyDuty = {
  assignmentId: 1,
  kind: 'PRIMARY',
  source: 'AUTO',
  date: '2027-01-11',
  startMin: 540,
  endMin: 660,
  room: 'Room 101',
  courseCode: 'SEN-311',
  courseTitle: 'Software Construction',
};
const standby: MyDuty = {
  ...seat,
  kind: 'STANDBY',
  room: null,
  courseCode: null,
  courseTitle: null,
};

describe('duty display', () => {
  it('labels the kind', () => {
    expect(dutyKindLabel('PRIMARY')).toBe('Primary');
    expect(dutyKindLabel('STANDBY')).toBe('Standby');
  });

  it('shows the room, or on call for standby', () => {
    expect(dutyPlace(seat)).toBe('Room 101');
    expect(dutyPlace(standby)).toBe('On call (any room)');
  });

  it('shows the course, or a dash for standby', () => {
    expect(dutyCourse(seat)).toBe('SEN-311 Software Construction');
    expect(dutyCourse(standby)).toBe('—');
  });
});

describe('localDateAndTime', () => {
  it('gives the local calendar date and HH:MM', () => {
    const local = new Date(2026, 11, 12, 9, 5).toISOString();
    expect(localDateAndTime(local)).toEqual({ date: '2026-12-12', time: '09:05' });
  });
});
