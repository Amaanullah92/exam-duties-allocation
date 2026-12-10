import { checkCandidate } from '../candidate';
import { checkEligibility } from '../eligibility';
import { ctx, DAY1, primary, seat, session, staff, standby, standbySlot } from './fixtures';

const sessions = [
  session(1, DAY1, '09:00', '11:00', 1),
  session(2, DAY1, '10:00', '12:00', 1),
  session(3, DAY1, '13:00', '15:00', 1),
];

describe('checkCandidate', () => {
  it('lets a standby person take a seat in their own session and returns their standby row', () => {
    const own = standby(1, 1);
    const result = checkCandidate(staff(1), seat(1, 11), ctx(sessions, [own]));
    expect(result).toEqual({ ok: true, reasons: [], ownStandby: own });
  });

  it('still reports OVERLAP for a standby target in the same session', () => {
    const result = checkCandidate(staff(1), standbySlot(1), ctx(sessions, [standby(1, 1)]));
    expect(result.ok).toBe(false);
    expect(result.reasons.map((r) => r.code)).toEqual(['OVERLAP']);
    expect(result.ownStandby).toBeNull();
  });

  it('only leaves out the standby row of the target session', () => {
    // Standby in session 2 overlaps session 1, so it still blocks the seat.
    const result = checkCandidate(staff(1), seat(1, 11), ctx(sessions, [standby(1, 2)]));
    expect(result.reasons.map((r) => r.code)).toEqual(['OVERLAP']);
    expect(result.ownStandby).toBeNull();
  });

  it('V8: a standby person already at maxDuties fails with MAX_TOTAL', () => {
    const own = standby(1, 1);
    const result = checkCandidate(
      staff(1, { maxDuties: 1 }),
      seat(1, 11),
      ctx(sessions, [own, primary(1, 3, 31)]),
    );
    expect(result.ok).toBe(false);
    expect(result.reasons.map((r) => r.code)).toEqual(['MAX_TOTAL']);
    expect(result.ownStandby).toBe(own);
  });

  it('gives the same answer as checkEligibility for someone who is not standby there', () => {
    const context = ctx(sessions, [primary(1, 2, 21)]);
    const result = checkCandidate(staff(1), seat(1, 11), context);
    expect(result).toEqual({
      ...checkEligibility(staff(1), seat(1, 11), context),
      ownStandby: null,
    });
  });
});
