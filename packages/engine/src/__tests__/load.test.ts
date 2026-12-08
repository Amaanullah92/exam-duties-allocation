import { indexSessions, staffLoad } from '../load';
import { DAY1, DAY2, primary, session, standby } from './fixtures';

const sessions = indexSessions([
  session(1, DAY1, '09:00', '12:00'), // 3h
  session(2, DAY1, '12:00', '14:00'), // 2h
  session(3, DAY2, '09:00', '11:00'), // 2h
  session(4, DAY2, '14:00', '15:30'), // 1.5h
]);

describe('staffLoad', () => {
  it('counts primary duties, hours and duties per day', () => {
    const assignments = [
      primary(1, 1, 11),
      primary(1, 2, 21),
      primary(1, 3, 31),
      primary(2, 1, 12),
    ];
    expect(staffLoad(1, assignments, sessions)).toEqual({
      duties: 3,
      hours: 7,
      perDay: { [DAY1]: 2, [DAY2]: 1 },
    });
  });

  it('does not count standby (BR-09)', () => {
    expect(staffLoad(1, [standby(1, 1), primary(1, 3, 31)], sessions)).toEqual({
      duties: 1,
      hours: 2,
      perDay: { [DAY2]: 1 },
    });
  });

  it('returns zero for a staff member with no duties', () => {
    expect(staffLoad(9, [primary(1, 1, 11)], sessions)).toEqual({
      duties: 0,
      hours: 0,
      perDay: {},
    });
  });

  it('supports fractional hours', () => {
    expect(staffLoad(1, [primary(1, 4, 41)], sessions).hours).toBe(1.5);
  });

  it('throws on an assignment in an unknown session', () => {
    expect(() => staffLoad(1, [primary(1, 99, 991)], sessions)).toThrow(/session 99/);
  });
});
