import { formatRange, formatTime, overlaps } from '../time';
import { busy, DAY1, DAY2 } from './fixtures';

describe('overlaps', () => {
  it('detects a partial overlap (09:00-12:00 vs 11:30-13:30) in both orders', () => {
    const a = busy(DAY1, '09:00', '12:00');
    const b = busy(DAY1, '11:30', '13:30');
    expect(overlaps(a, b)).toBe(true);
    expect(overlaps(b, a)).toBe(true);
  });

  it('allows back-to-back ranges (end == start)', () => {
    const a = busy(DAY1, '09:00', '11:00');
    const b = busy(DAY1, '11:00', '13:00');
    expect(overlaps(a, b)).toBe(false);
    expect(overlaps(b, a)).toBe(false);
  });

  it('ignores ranges on different dates', () => {
    expect(overlaps(busy(DAY1, '09:00', '11:00'), busy(DAY2, '09:00', '11:00'))).toBe(false);
  });

  it('detects a range fully inside another', () => {
    expect(overlaps(busy(DAY1, '08:00', '17:00'), busy(DAY1, '10:00', '10:30'))).toBe(true);
  });
});

describe('formatTime / formatRange', () => {
  it('formats minutes as HH:MM', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(570)).toBe('09:30');
  });

  it('formats a range with its date', () => {
    expect(formatRange(busy(DAY1, '09:00', '12:00'))).toBe('2027-01-12 09:00-12:00');
  });
});
