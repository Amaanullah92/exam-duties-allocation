// Unit tests for the required invigilator count per session room (BR-05).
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
