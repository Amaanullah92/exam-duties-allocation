// Reason text tests: labels, sentences and reading reasons out of a 409 RULE_VIOLATION.
import { ApiError } from '../api';
import { REASON_LABELS, reasonLabel, reasonText, violationReasons } from '../reasons';

describe('reasonLabel', () => {
  it('has a plain-word label for every engine reason code', () => {
    expect(Object.keys(REASON_LABELS).sort()).toEqual(
      ['INACTIVE', 'MAX_PER_DAY', 'MAX_TOTAL', 'OVERLAP', 'UNAVAILABLE'].sort(),
    );
    expect(reasonLabel('OVERLAP')).toBe('Time clash');
    expect(reasonLabel('MAX_PER_DAY')).toBe('Daily duty limit reached');
  });

  it('shows an unknown code as it is', () => {
    expect(reasonLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW');
  });
});

describe('reasonText', () => {
  it('puts the label before the engine message', () => {
    expect(
      reasonText({ code: 'OVERLAP', message: 'T-002 already has a duty 2027-01-11 09:00-11:00' }),
    ).toBe('Time clash: T-002 already has a duty 2027-01-11 09:00-11:00');
  });
});

describe('violationReasons', () => {
  it('returns every reason of a RULE_VIOLATION error', () => {
    const reasons = [
      { code: 'OVERLAP', message: 'T-002 already has a duty 2027-01-11 09:00-11:00' },
      { code: 'MAX_PER_DAY', message: 'T-002 already has 2 of 2 duties on 2027-01-11' },
    ];
    const error = new ApiError(409, 'RULE_VIOLATION', 'T-002 cannot take this duty', { reasons });
    expect(violationReasons(error)).toEqual(reasons);
  });

  it('returns [] for other errors and for missing details', () => {
    expect(violationReasons(new ApiError(409, 'ROOM_FULL', 'Full'))).toEqual([]);
    expect(violationReasons(new ApiError(409, 'RULE_VIOLATION', 'x'))).toEqual([]);
    expect(violationReasons(new Error('x'))).toEqual([]);
  });
});
