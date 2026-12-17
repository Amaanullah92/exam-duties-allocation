// Dashboard helper tests: draft and latest version, schedule and staff totals, open places and
// the seat mismatch warning.
import {
  draftPlaces,
  placesSourceText,
  publishedPlaces,
  rosterState,
  scheduleTotals,
  seatMismatch,
  staffTotals,
} from '../dashboard';
import type { DraftResponse, SessionResponse, VacanciesResponse } from '../draft-roster';
import type { VersionRow } from '../publishing';

function version(id: number, versionNo: number, status: VersionRow['status']): VersionRow {
  return {
    id,
    versionNo,
    status,
    basedOnId: null,
    createdAt: '2026-12-17T09:00:00.000Z',
    publishedAt: status === 'PUBLISHED' ? '2026-12-17T10:00:00.000Z' : null,
    publishedBy: null,
    assignmentCount: 0,
    vacancyCount: 0,
  };
}

function session(id: number, date: string, required: number[], standbyCount: number) {
  return {
    id,
    date,
    startMin: 540,
    endMin: 660,
    label: null,
    standbyCount,
    sessionRooms: required.map((r, i) => ({
      id: id * 10 + i,
      sessionId: id,
      courseCode: 'X',
      courseTitle: 'X',
      required: r,
      room: { id: i + 1, name: `R${i + 1}`, type: 'CLASSROOM' },
    })),
  } satisfies SessionResponse;
}

describe('rosterState', () => {
  it('finds the draft and the highest published version', () => {
    const state = rosterState([
      version(3, 3, 'DRAFT'),
      version(1, 1, 'PUBLISHED'),
      version(2, 2, 'PUBLISHED'),
    ]);
    expect(state.draft?.versionNo).toBe(3);
    expect(state.latestPublished?.versionNo).toBe(2);
  });

  it('returns nulls for an empty list', () => {
    expect(rosterState([])).toEqual({ draft: null, latestPublished: null });
  });
});

describe('scheduleTotals', () => {
  it('adds up sessions, days, rooms, required seats and standby positions', () => {
    const sessions = [
      session(1, '2027-01-11', [2, 3], 1),
      session(2, '2027-01-11', [2], 2),
      session(3, '2027-01-12', [], 0),
    ];
    expect(scheduleTotals(sessions)).toEqual({
      sessions: 3,
      days: 2,
      sessionRooms: 3,
      seats: 7,
      standbyPositions: 3,
    });
  });
});

describe('staffTotals', () => {
  it('counts active and inactive staff', () => {
    expect(staffTotals([{ active: true }, { active: false }, { active: true }])).toEqual({
      active: 2,
      inactive: 1,
    });
  });
});

describe('open places', () => {
  const draft = {
    version: { id: 4, versionNo: 4, status: 'DRAFT', createdAt: '' },
    assignments: [{ kind: 'PRIMARY' }, { kind: 'PRIMARY' }, { kind: 'STANDBY' }],
    workload: [],
    conflicts: [{}],
  } as unknown as DraftResponse;
  const vacancies = {
    versionId: 4,
    seats: [{ openSeatNos: [2, 3] }],
    standby: [{ openPositionNos: [1] }],
  } as unknown as VacanciesResponse;

  it('counts the draft live, with conflicts', () => {
    const places = draftPlaces(draft, vacancies);
    expect(places).toEqual({
      source: 'draft',
      versionNo: 4,
      assignedSeats: 2,
      openSeats: 2,
      openStandby: 1,
      conflicts: 1,
    });
    expect(placesSourceText(places)).toBe('Draft version 4 (live)');
  });

  it('uses the snapshot counts for a published version, without conflicts', () => {
    const places = publishedPlaces(2, {
      assignments: 60,
      primary: 49,
      standby: 11,
      openSeats: 0,
      openStandby: 0,
    });
    expect(places).toMatchObject({ assignedSeats: 49, openSeats: 0, conflicts: null });
    expect(placesSourceText(places)).toBe('Version 2 (at publish)');
  });
});

describe('seatMismatch', () => {
  const published = publishedPlaces(1, {
    assignments: 56,
    primary: 46,
    standby: 10,
    openSeats: 3,
    openStandby: 1,
  });

  it('is null when assigned plus open seats equal the required seats', () => {
    expect(seatMismatch(published, 49)).toBeNull();
  });

  it('explains a published version whose sessions changed later', () => {
    expect(seatMismatch(published, 50)).toBe(
      'Version 1 had 46 assigned seats and 3 open when published, but the sessions now require 50 seats. The sessions changed after publishing.',
    );
  });

  it('points to the draft page when the draft holds more seats than required', () => {
    const places = {
      ...published,
      source: 'draft' as const,
      versionNo: 2,
      assignedSeats: 1,
      openSeats: 0,
    };
    expect(seatMismatch(places, 0)).toBe(
      'Draft version 2 has 1 assigned seat and 0 open, but the sessions now require 0 seats. Check the Draft roster page for rooms over required.',
    );
  });
});
