// Publishing screen helpers: Revise state, publish prompt, change log descriptions and filters.
import { ApiError } from '../api';
import type { SessionResponse } from '../draft-roster';
import {
  buildLookups,
  describeChange,
  EMPTY_FILTERS,
  filterErrorMessage,
  filtersFromParams,
  filtersToQuery,
  formatTimestamp,
  pageRangeText,
  publishPrompt,
  reviseState,
  type ChangeAction,
  type ChangeLogItem,
  type VersionRow,
} from '../publishing';

function versionRow(id: number, versionNo: number, status: VersionRow['status']): VersionRow {
  return {
    id,
    versionNo,
    status,
    basedOnId: null,
    createdAt: '2026-12-14T10:00:00Z',
    publishedAt: null,
    publishedBy: null,
    assignmentCount: 0,
    vacancyCount: 0,
  };
}

const session: SessionResponse = {
  id: 7,
  date: '2027-01-11',
  startMin: 540,
  endMin: 720,
  label: null,
  standbyCount: 1,
  sessionRooms: [
    {
      id: 16,
      sessionId: 7,
      courseCode: 'SEN-311',
      courseTitle: 'Software Construction',
      required: 1,
      room: { id: 1, name: 'Room 101', type: 'CLASSROOM' },
    },
  ],
};

const lookups = buildLookups(
  [
    { id: 1, code: 'T-001', name: 'Dr. Ayesha Siddiqui' },
    { id: 5, code: 'T-005', name: 'Mr. Usman Raza' },
  ],
  [versionRow(10, 1, 'PUBLISHED'), versionRow(11, 2, 'PUBLISHED')],
  [session],
);

function item(action: ChangeAction, details: unknown, versionNo: number | null = 2): ChangeLogItem {
  return {
    id: 1,
    at: '2026-12-14T10:00:00Z',
    action,
    versionId: 11,
    versionNo,
    actor: { id: 1, name: 'coordinator@examduties.local' },
    details,
  };
}

describe('reviseState', () => {
  it('is allowed when something is published and there is no draft', () => {
    expect(reviseState([versionRow(10, 1, 'PUBLISHED')])).toEqual({ ok: true, reason: null });
  });

  it('is blocked while a draft exists', () => {
    const state = reviseState([versionRow(11, 2, 'DRAFT'), versionRow(10, 1, 'PUBLISHED')]);
    expect(state.ok).toBe(false);
    expect(state.reason).toMatch(/draft already exists/);
  });

  it('is blocked when nothing is published', () => {
    expect(reviseState([]).reason).toMatch(/Nothing is published/);
  });
});

describe('publishPrompt', () => {
  it('has no warning when every place is filled', () => {
    expect(publishPrompt(1, 0, 0)).toEqual({
      question:
        'Publish version 1? Staff will see this roster, and it cannot be changed afterwards.',
      warning: null,
    });
  });

  it('warns about open seats and standby positions', () => {
    expect(publishPrompt(2, 3, 1).warning).toBe(
      '3 open seats and 1 open standby position stay unfilled in the published roster.',
    );
    expect(publishPrompt(2, 1, 0).warning).toBe(
      '1 open seat stays unfilled in the published roster.',
    );
  });
});

describe('describeChange', () => {
  it('describes a new first draft and a revised draft', () => {
    expect(describeChange(item('DRAFT_CREATED', { versionNo: 1 }), lookups)).toBe(
      'Created draft version 1.',
    );
    expect(
      describeChange(
        item('DRAFT_CREATED', { versionNo: 2, basedOnVersionId: 10, copied: 60 }),
        lookups,
      ),
    ).toBe('Created draft version 2 from version 1 (60 assignments copied).');
  });

  it('describes fill and reset generation', () => {
    const fill = {
      mode: 'fill',
      created: 49,
      kept: 11,
      removed: 0,
      vacancies: 0,
      standbyShortfalls: 0,
    };
    expect(describeChange(item('ALLOCATION_GENERATED', fill), lookups)).toBe(
      'Generated (fill): 49 added, 11 kept; every place filled.',
    );
    const reset = {
      mode: 'reset',
      created: 56,
      kept: 0,
      removed: 60,
      vacancies: 3,
      standbyShortfalls: 1,
    };
    expect(describeChange(item('ALLOCATION_GENERATED', reset), lookups)).toBe(
      'Generated (reset): 60 removed first, 56 added; 3 seats and 1 standby position left open.',
    );
  });

  it('describes added, replaced and removed assignments with names and the slot', () => {
    expect(
      describeChange(
        item('ASSIGNMENT_ADDED', {
          staffId: 5,
          sessionId: 7,
          sessionRoomId: 16,
          kind: 'PRIMARY',
          movedFromStandby: true,
        }),
        lookups,
      ),
    ).toBe(
      'Added T-005 Mr. Usman Raza to a seat (Room 101, Mon 11 Jan 2027 09:00–12:00) (moved from standby).',
    );
    expect(
      describeChange(item('ASSIGNMENT_REPLACED', { fromStaffId: 1, toStaffId: 5 }), lookups),
    ).toBe('Replaced T-001 Dr. Ayesha Siddiqui with T-005 Mr. Usman Raza.');
    expect(
      describeChange(
        item('ASSIGNMENT_REMOVED', {
          staffId: 1,
          sessionId: 7,
          sessionRoomId: null,
          kind: 'STANDBY',
        }),
        lookups,
      ),
    ).toBe('Removed T-001 Dr. Ayesha Siddiqui from standby (Mon 11 Jan 2027 09:00–12:00).');
  });

  it('describes publishing with the staff whose duties changed', () => {
    expect(
      describeChange(
        item('VERSION_PUBLISHED', { versionNo: 1, basedOnVersionId: null, changedStaff: [] }, 1),
        lookups,
      ),
    ).toBe('Published version 1.');
    const v2 = {
      versionNo: 2,
      basedOnVersionId: 10,
      changedStaff: [
        { staffId: 1, added: 0, removed: 1 },
        { staffId: 5, added: 1, removed: 1 },
      ],
    };
    expect(describeChange(item('VERSION_PUBLISHED', v2), lookups)).toBe(
      'Published version 2 (based on version 1); duties changed for 2 people: T-001 (+0 −1), T-005 (+1 −1).',
    );
    const same = { ...v2, changedStaff: [] };
    expect(describeChange(item('VERSION_PUBLISHED', same), lookups)).toBe(
      "Published version 2 (based on version 1); nobody's duties changed.",
    );
  });

  it('describes staff portal actions from their common fields', () => {
    expect(
      describeChange(item('CANCELLATION_REQUESTED', { staffId: 1, reason: 'Medical' }), lookups),
    ).toBe('Cancellation requested for T-001 Dr. Ayesha Siddiqui: “Medical”.');
    expect(
      describeChange(item('CANCELLATION_APPROVED', { staffId: 1, replacementStaffId: 5 }), lookups),
    ).toBe(
      'Cancellation approved for T-001 Dr. Ayesha Siddiqui, replaced by T-005 Mr. Usman Raza.',
    );
  });

  it('falls back to ids when a name or session is unknown, and copes with empty details', () => {
    expect(
      describeChange(item('ASSIGNMENT_REPLACED', { fromStaffId: 9, toStaffId: 5 }), lookups),
    ).toBe('Replaced staff #9 with T-005 Mr. Usman Raza.');
    expect(describeChange(item('ASSIGNMENT_ADDED', { staffId: 5, sessionId: 99 }), lookups)).toBe(
      'Added T-005 Mr. Usman Raza to a seat.',
    );
    expect(describeChange(item('STANDBY_ACTIVATED', null), lookups)).toBe('Standby activated.');
  });
});

describe('change log filters', () => {
  it('reads the URL and writes back only the filters that are set', () => {
    const params = new URLSearchParams('action=VERSION_PUBLISHED&from=2026-12-14&page=3');
    const filters = filtersFromParams(params);
    expect(filters).toEqual({
      ...EMPTY_FILTERS,
      action: 'VERSION_PUBLISHED',
      from: '2026-12-14',
      page: 3,
    });
    expect(filtersToQuery(filters)).toBe('action=VERSION_PUBLISHED&from=2026-12-14&page=3');
  });

  it('keeps a page size from the URL', () => {
    const filters = filtersFromParams(new URLSearchParams('pageSize=3&page=2'));
    expect(filters).toEqual({ ...EMPTY_FILTERS, page: 2, pageSize: '3' });
    expect(filtersToQuery(filters)).toBe('page=2&pageSize=3');
  });

  it('treats a missing or bad page as page 1, and page 1 is left out of the query', () => {
    expect(filtersFromParams(new URLSearchParams('page=abc')).page).toBe(1);
    expect(filtersFromParams(new URLSearchParams('page=0')).page).toBe(1);
    expect(filtersToQuery(EMPTY_FILTERS)).toBe('');
  });

  it("shows the bad filter's own message from a 400, or the general message otherwise", () => {
    const bad = new ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', [
      { path: 'to', message: 'The end date must be on or after the start date' },
    ]);
    expect(filterErrorMessage(bad)).toBe('The end date must be on or after the start date');
    const down = new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Is the API running?');
    expect(filterErrorMessage(down)).toBe('Cannot reach the server. Is the API running?');
  });

  it('shows the range of rows on a page', () => {
    expect(pageRangeText(2, 20, 20, 57)).toBe('Showing 21–40 of 57');
    expect(pageRangeText(3, 20, 17, 57)).toBe('Showing 41–57 of 57');
    expect(pageRangeText(1, 20, 0, 0)).toBe('No entries');
  });
});

describe('formatTimestamp', () => {
  it('formats a time in the local timezone', () => {
    // Built from local parts so the test passes in any timezone.
    const local = new Date(2026, 11, 14, 15, 42).toISOString();
    expect(formatTimestamp(local)).toBe('Mon 14 Dec 2026, 15:42');
  });

  it('returns the input when it is not a date', () => {
    expect(formatTimestamp('nope')).toBe('nope');
  });
});
