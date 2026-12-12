// Time display helper tests: HH:MM, ranges, readable dates and hours.
import { formatDate, formatHours, formatTime, formatTimeRange } from '../time';

describe('formatTime', () => {
  it('pads hours and minutes to two digits', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(9 * 60)).toBe('09:00');
    expect(formatTime(11 * 60 + 30)).toBe('11:30');
    expect(formatTime(23 * 60 + 59)).toBe('23:59');
  });
});

describe('formatTimeRange', () => {
  it('joins start and end with a dash', () => {
    expect(formatTimeRange(540, 720)).toBe('09:00–12:00');
  });
});

describe('formatDate', () => {
  it('adds the weekday and month name', () => {
    expect(formatDate('2027-01-11')).toBe('Mon 11 Jan 2027');
    expect(formatDate('2026-12-31')).toBe('Thu 31 Dec 2026');
  });

  it('returns text that is not a date unchanged', () => {
    expect(formatDate('soon')).toBe('soon');
  });
});

describe('formatHours', () => {
  it('shows whole and fractional hours', () => {
    expect(formatHours(6)).toBe('6 h');
    expect(formatHours(1.5)).toBe('1.5 h');
    expect(formatHours(0)).toBe('0 h');
  });

  it('rounds long fractions to two decimals', () => {
    expect(formatHours(4 / 3)).toBe('1.33 h');
  });
});
