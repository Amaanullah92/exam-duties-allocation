// Plural helper tests: singular only for exactly one.
import { pluralize } from '../plural';

describe('pluralize', () => {
  it('uses the singular word for exactly one', () => {
    expect(pluralize(1, 'duty', 'duties')).toBe('1 duty');
  });

  it('uses the plural word for zero and for many', () => {
    expect(pluralize(0, 'duty', 'duties')).toBe('0 duties');
    expect(pluralize(3, 'seat', 'seats')).toBe('3 seats');
    expect(pluralize(2, 'standby position', 'standby positions')).toBe('2 standby positions');
  });
});
