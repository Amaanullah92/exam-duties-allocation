// Unit tests for the small master data helpers: required count, date check, duplicate errors.
import { isRealDate } from '../common.schemas';
import { conflictIfDuplicate, isUniqueViolation } from '../db-errors';
import { DEFAULT_REQUIRED, requiredFor } from '../required';

describe('requiredFor', () => {
  it('uses the room type default when there is no override', () => {
    expect(requiredFor(null, 'CLASSROOM')).toBe(1);
    expect(requiredFor(null, 'LAB')).toBe(2);
    expect(requiredFor(null, 'SYNDICATE')).toBe(2);
  });

  it('uses the override when one is set', () => {
    expect(requiredFor(1, 'SYNDICATE')).toBe(1);
    expect(requiredFor(3, 'CLASSROOM')).toBe(3);
  });

  it('matches the defaults in the PRD', () => {
    expect(DEFAULT_REQUIRED).toEqual({ CLASSROOM: 1, LAB: 2, SYNDICATE: 2 });
  });
});

describe('isRealDate', () => {
  it.each(['2027-01-11', '2028-02-29', '2027-12-31'])('accepts %s', (date) => {
    expect(isRealDate(date)).toBe(true);
  });

  it.each(['2027-02-29', '2027-02-30', '2027-13-01', '2027-00-10', '2027-1-11', '11-01-2027', ''])(
    'rejects %p',
    (date) => {
      expect(isRealDate(date)).toBe(false);
    },
  );
});

describe('duplicate errors', () => {
  const duplicate = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });

  it('recognises Prisma unique violations only', () => {
    expect(isUniqueViolation(duplicate)).toBe(true);
    expect(isUniqueViolation(Object.assign(new Error('Not found'), { code: 'P2025' }))).toBe(false);
    expect(isUniqueViolation('P2002')).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });

  it('turns a unique violation into a 409 and leaves other errors alone', () => {
    expect(conflictIfDuplicate(duplicate, 'Taken')).toMatchObject({
      status: 409,
      message: 'Taken',
    });
    const other = new Error('boom');
    expect(conflictIfDuplicate(other, 'Taken')).toBe(other);
  });
});
