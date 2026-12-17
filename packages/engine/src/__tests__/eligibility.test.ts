import { checkEligibility } from '../eligibility';
import type { EligibilityResult } from '../types';
import {
  busy,
  ctx,
  DAY1,
  DAY2,
  primary,
  seat,
  session,
  staff,
  standby,
  standbySlot,
} from './fixtures';

// S1 and S2 overlap partially (V2). S3 starts exactly when S1 ends. S4 is on another day.
const S1 = session(1, DAY1, '09:00', '12:00');
const S2 = session(2, DAY1, '11:30', '13:30');
const S3 = session(3, DAY1, '12:00', '14:00');
const S4 = session(4, DAY2, '09:00', '11:00');
const sessions = [S1, S2, S3, S4];

function codes(result: EligibilityResult): string[] {
  return result.reasons.map((r) => r.code);
}

describe('checkEligibility', () => {
  it('accepts a free, active staff member', () => {
    expect(checkEligibility(staff(1), seat(1, 11), ctx(sessions, []))).toEqual({
      ok: true,
      reasons: [],
    });
  });

  it('rejects inactive staff (BR-13)', () => {
    const result = checkEligibility(staff(1, { active: false }), seat(1, 11), ctx(sessions, []));
    expect(result.ok).toBe(false);
    expect(codes(result)).toEqual(['INACTIVE']);
  });

  describe('unavailability (BR-02, V3)', () => {
    it('rejects staff unavailable for part of the session', () => {
      const s = staff(1, { unavailability: [busy(DAY1, '11:00', '11:15')] });
      expect(codes(checkEligibility(s, seat(1, 11), ctx(sessions, [])))).toEqual(['UNAVAILABLE']);
    });

    it('accepts staff whose unavailability ends exactly when the session starts', () => {
      const s = staff(1, { unavailability: [busy(DAY1, '08:00', '09:00')] });
      expect(checkEligibility(s, seat(1, 11), ctx(sessions, [])).ok).toBe(true);
    });

    it('ignores unavailability on another date', () => {
      const s = staff(1, { unavailability: [busy(DAY2, '00:00', '23:59')] });
      expect(checkEligibility(s, seat(1, 11), ctx(sessions, [])).ok).toBe(true);
    });
  });

  describe('overlap (BR-01, BR-14, V2)', () => {
    it('rejects 11:30-13:30 when already on duty 09:00-12:00', () => {
      const result = checkEligibility(staff(1), seat(2, 21), ctx(sessions, [primary(1, 1, 11)]));
      expect(codes(result)).toEqual(['OVERLAP']);
    });

    it('allows back-to-back sessions', () => {
      const result = checkEligibility(staff(1), seat(3, 31), ctx(sessions, [primary(1, 1, 11)]));
      expect(result.ok).toBe(true);
    });

    it('rejects a second room in the same session', () => {
      const result = checkEligibility(staff(1), seat(1, 12), ctx(sessions, [primary(1, 1, 11)]));
      expect(codes(result)).toEqual(['OVERLAP']);
    });

    it('lets a standby block an overlapping primary', () => {
      const context = ctx(sessions, [standby(1, 1)]);
      expect(codes(checkEligibility(staff(1), seat(2, 21), context))).toEqual(['OVERLAP']);
      expect(codes(checkEligibility(staff(1), seat(1, 11), context))).toEqual(['OVERLAP']);
    });

    it('lets a primary block an overlapping standby', () => {
      const result = checkEligibility(staff(1), standbySlot(2), ctx(sessions, [primary(1, 1, 11)]));
      expect(codes(result)).toEqual(['OVERLAP']);
    });

    it("ignores other staff members' duties", () => {
      const result = checkEligibility(staff(1), seat(1, 11), ctx(sessions, [primary(2, 1, 11)]));
      expect(result.ok).toBe(true);
    });
  });

  describe('limits (BR-03, BR-04, V5)', () => {
    it('rejects when maxDuties is already reached', () => {
      const s = staff(1, { maxDuties: 2, maxPerDay: 5 });
      const context = ctx(sessions, [primary(1, 1, 11), primary(1, 4, 41)]);
      expect(codes(checkEligibility(s, seat(3, 31), context))).toEqual(['MAX_TOTAL']);
    });

    it('allows the duty that makes the total exactly maxDuties', () => {
      const s = staff(1, { maxDuties: 2 });
      const result = checkEligibility(s, seat(1, 11), ctx(sessions, [primary(1, 4, 41)]));
      expect(result.ok).toBe(true);
    });

    it('rejects when maxPerDay is already reached on that date', () => {
      const s = staff(1, { maxPerDay: 1 });
      const result = checkEligibility(s, seat(3, 31), ctx(sessions, [primary(1, 1, 11)]));
      expect(codes(result)).toEqual(['MAX_PER_DAY']);
    });

    it('does not count duties on other dates toward maxPerDay', () => {
      const s = staff(1, { maxPerDay: 1 });
      const result = checkEligibility(s, seat(1, 11), ctx(sessions, [primary(1, 4, 41)]));
      expect(result.ok).toBe(true);
    });

    it('says "duty" in the reason when the limit is 1', () => {
      const s = staff(1, { maxDuties: 1, maxPerDay: 1 });
      const result = checkEligibility(s, seat(3, 31), ctx(sessions, [primary(1, 1, 11)]));
      expect(result.reasons.map((r) => r.message)).toEqual([
        'T-001 already has 1 of 1 duty',
        `T-001 already has 1 of 1 duty on ${DAY1}`,
      ]);
    });

    it('says "duties" in the reason when the limit is above 1', () => {
      const s = staff(1, { maxDuties: 2, maxPerDay: 2 });
      const context = ctx(sessions, [primary(1, 1, 11), primary(1, 3, 31)]);
      expect(checkEligibility(s, seat(4, 41), context).reasons.map((r) => r.message)).toEqual([
        'T-001 already has 2 of 2 duties',
      ]);
      expect(checkEligibility(s, seat(2, 21), context).reasons.map((r) => r.message)).toContain(
        `T-001 already has 2 of 2 duties on ${DAY1}`,
      );
    });

    it('does not apply limits to a standby target (BR-09)', () => {
      const s = staff(1, { maxDuties: 1, maxPerDay: 1 });
      const result = checkEligibility(s, standbySlot(3), ctx(sessions, [primary(1, 1, 11)]));
      expect(result.ok).toBe(true);
    });

    it('does not count standby toward limits (BR-09)', () => {
      const s = staff(1, { maxDuties: 1, maxPerDay: 1 });
      const result = checkEligibility(s, seat(1, 11), ctx(sessions, [standby(1, 4)]));
      expect(result.ok).toBe(true);
    });
  });

  it('returns every failing reason, not just the first', () => {
    const s = staff(1, {
      active: false,
      maxDuties: 1,
      maxPerDay: 1,
      unavailability: [busy(DAY1, '13:00', '14:00')],
    });
    const result = checkEligibility(s, seat(2, 21), ctx(sessions, [primary(1, 1, 11)]));
    expect(result.ok).toBe(false);
    expect(codes(result)).toEqual([
      'INACTIVE',
      'UNAVAILABLE',
      'OVERLAP',
      'MAX_TOTAL',
      'MAX_PER_DAY',
    ]);
    for (const reason of result.reasons) expect(reason.message).toContain('T-001');
  });

  it('throws on an unknown target session', () => {
    expect(() => checkEligibility(staff(1), seat(99, 991), ctx(sessions, []))).toThrow(
      /session 99/,
    );
  });
});
