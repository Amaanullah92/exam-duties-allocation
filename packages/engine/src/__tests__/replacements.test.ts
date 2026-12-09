import { checkEligibility } from '../eligibility';
import { indexSessions } from '../load';
import { suggestReplacements } from '../replacements';
import type { AssignmentInput, ReplacementContext, StaffInput } from '../types';
import { busy, DAY1, DAY2, primary, seat, session, staff, standby } from './fixtures';

const sessions = [
  session(1, DAY1, '09:00', '11:00', 1),
  session(2, DAY2, '09:00', '11:00', 1),
  session(3, DAY1, '13:00', '15:00', 1),
];

function context(staffList: StaffInput[], assignments: AssignmentInput[]): ReplacementContext {
  return { staff: staffList, sessions: indexSessions(sessions), assignments };
}

function ids(candidates: { staffId: number }[]): number[] {
  return candidates.map((c) => c.staffId);
}

describe('suggestReplacements', () => {
  it('lists the standby of the target session first, even with more hours', () => {
    // Staff 1 is cancelling room 11. Staff 2 is standby in session 1 and has 2h elsewhere.
    const result = suggestReplacements(
      seat(1, 11),
      1,
      context(
        [staff(1), staff(2), staff(3)],
        [primary(1, 1, 11), standby(2, 1), primary(2, 3, 31)],
      ),
    );
    expect(result).toEqual([
      { staffId: 2, code: 'T-002', isStandby: true, hours: 2, duties: 1 },
      { staffId: 3, code: 'T-003', isStandby: false, hours: 0, duties: 0 },
    ]);
  });

  it('never suggests the excluded staff member', () => {
    const result = suggestReplacements(seat(2, 21), 3, context([staff(3), staff(4)], []));
    expect(ids(result)).toEqual([4]);
  });

  it('leaves out ineligible staff', () => {
    const result = suggestReplacements(
      seat(1, 11),
      1,
      context(
        [
          staff(1),
          staff(4, { unavailability: [busy(DAY1, '10:00', '12:00')] }),
          staff(5),
          staff(6),
        ],
        [primary(1, 1, 11), primary(5, 1, 12)],
      ),
    );
    expect(ids(result)).toEqual([6]);
  });

  it('V8: rejects a standby over the duty limit and suggests another candidate', () => {
    const staffList = [staff(1), staff(2, { maxDuties: 1 }), staff(3)];
    const assignments = [primary(1, 1, 11), standby(2, 1), primary(2, 2, 21)];

    // Activating the standby directly is rejected with MAX_TOTAL ...
    const withoutOwnStandby = assignments.filter((a) => a.kind !== 'STANDBY');
    const direct = checkEligibility(staffList[1], seat(1, 11), {
      sessions: indexSessions(sessions),
      assignments: withoutOwnStandby,
    });
    expect(direct.reasons.map((r) => r.code)).toEqual(['MAX_TOTAL']);

    // ... and the suggestions skip them and offer staff 3.
    const result = suggestReplacements(seat(1, 11), 1, context(staffList, assignments));
    expect(ids(result)).toEqual([3]);
  });

  it("does not count a standby's own standby slot as an overlap for activation", () => {
    const result = suggestReplacements(
      seat(1, 11),
      1,
      context([staff(1), staff(2)], [primary(1, 1, 11), standby(2, 1)]),
    );
    expect(result).toEqual([{ staffId: 2, code: 'T-002', isStandby: true, hours: 0, duties: 0 }]);
  });

  it('treats standby of another session as a normal candidate, sorted by hours', () => {
    const result = suggestReplacements(
      seat(1, 11),
      null,
      context([staff(3), staff(4), staff(5)], [standby(3, 2), primary(4, 3, 31)]),
    );
    expect(result.map((c) => [c.staffId, c.isStandby])).toEqual([
      [3, false],
      [5, false],
      [4, false],
    ]);
  });
});
