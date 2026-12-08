import { diffVersions } from '../diff';
import { primary, standby } from './fixtures';

describe('diffVersions', () => {
  it('returns nothing for identical versions', () => {
    const roster = [primary(1, 1, 11), standby(2, 1)];
    expect(diffVersions(roster, [...roster])).toEqual([]);
  });

  it('reports an added duty', () => {
    expect(diffVersions([], [primary(1, 1, 11)])).toEqual([
      { staffId: 1, added: [primary(1, 1, 11)], removed: [] },
    ]);
  });

  it('reports a removed duty', () => {
    expect(diffVersions([primary(1, 1, 11)], [])).toEqual([
      { staffId: 1, added: [], removed: [primary(1, 1, 11)] },
    ]);
  });

  it('reports a room move in the same session as one removed and one added', () => {
    expect(diffVersions([primary(1, 1, 11)], [primary(1, 1, 12)])).toEqual([
      { staffId: 1, added: [primary(1, 1, 12)], removed: [primary(1, 1, 11)] },
    ]);
  });

  it('reports a standby activation as standby removed and primary added', () => {
    expect(diffVersions([standby(2, 1)], [primary(2, 1, 11)])).toEqual([
      { staffId: 2, added: [primary(2, 1, 11)], removed: [standby(2, 1)] },
    ]);
  });

  it('lists only changed staff, sorted by staff id', () => {
    const before = [primary(3, 1, 11), primary(1, 2, 21), primary(2, 3, 31)];
    const after = [primary(1, 2, 21), primary(2, 3, 31), primary(5, 1, 11)];
    expect(diffVersions(before, after).map((c) => c.staffId)).toEqual([3, 5]);
  });
});
