// Cancellation display helpers: status, duty text, decisions, the pending badge map, and reading a
// V8 refusal out of a 409.
import { ApiError } from '../api';
import {
  approvedText,
  canRequestCancellation,
  decisionText,
  dutyPlaceText,
  dutyWhenText,
  loadText,
  pendingByAssignment,
  replacementRefusal,
  statusLabel,
  statusTone,
  timestampText,
  type ApproveResponse,
  type CancellationItem,
  type MyCancellation,
} from '../cancellations';
import type { MyDuty } from '../my-duties';

const item: CancellationItem = {
  id: 7,
  status: 'PENDING',
  reason: 'Medical appointment',
  createdAt: '2026-12-16T09:00:00Z',
  staff: { id: 1, code: 'T-001', name: 'Dr. Ayesha Siddiqui' },
  duty: {
    assignmentId: 101,
    versionId: 1,
    session: { id: 1, date: '2027-01-11', startMin: 540, endMin: 660 },
    room: 'Room 101',
    courseCode: 'SEN-311',
    courseTitle: 'Software Construction',
  },
  replacement: null,
  decidedBy: null,
  decidedAt: null,
  note: null,
};
const t4 = { id: 4, code: 'T-004', name: 'Mr. Bilal Ahmed' };

function mine(overrides: Partial<MyCancellation>): MyCancellation {
  return { ...item, currentAssignmentId: 101, ...overrides };
}

describe('status', () => {
  it('has a label and a tone for each status', () => {
    expect(statusLabel('PENDING')).toBe('Pending');
    expect(statusTone('PENDING')).toBe('warning');
    expect(statusTone('APPROVED')).toBe('success');
    expect(statusTone('REJECTED')).toBe('danger');
  });
});

describe('duty text', () => {
  it('shows the course and room, and the date and time', () => {
    expect(dutyPlaceText(item.duty)).toBe('SEN-311, Room 101');
    expect(dutyWhenText(item.duty)).toBe('Mon 11 Jan 2027, 09:00–11:00');
  });
});

describe('decisionText', () => {
  it('describes each outcome', () => {
    expect(decisionText(item)).toBe('Waiting for the coordinator');
    expect(decisionText({ ...item, status: 'APPROVED', replacement: t4 })).toBe(
      'Approved, Mr. Bilal Ahmed (T-004) covers',
    );
    expect(decisionText({ ...item, status: 'APPROVED' })).toBe('Approved, seat left vacant');
    expect(decisionText({ ...item, status: 'REJECTED', note: 'No cover' })).toBe(
      'Rejected: No cover',
    );
    expect(decisionText({ ...item, status: 'REJECTED' })).toBe('Rejected');
  });
});

describe('pending badges', () => {
  const seat: MyDuty = {
    assignmentId: 101,
    kind: 'PRIMARY',
    source: 'AUTO',
    date: '2027-01-11',
    startMin: 540,
    endMin: 660,
    room: 'Room 101',
    courseCode: 'SEN-311',
    courseTitle: 'Software Construction',
  };

  it('keys only pending requests by their duty in the current roster', () => {
    const map = pendingByAssignment([
      mine({ id: 1 }),
      mine({ id: 2, status: 'REJECTED', currentAssignmentId: 102 }),
      mine({ id: 3, currentAssignmentId: null }),
    ]);
    expect([...map.keys()]).toEqual([101]);
    expect(map.get(101)?.id).toBe(1);
  });

  it('allows a request only for a primary duty without a pending one', () => {
    const pending = new Map([[101, true]]);
    expect(canRequestCancellation(seat, new Map())).toBe(true);
    expect(canRequestCancellation(seat, pending)).toBe(false);
    expect(canRequestCancellation({ ...seat, kind: 'STANDBY' }, new Map())).toBe(false);
  });
});

describe('replacementRefusal', () => {
  it('reads the reasons and other candidates of a 409 RULE_VIOLATION', () => {
    const suggestion = { staff: t4, isStandby: false, hours: 2, duties: 1 };
    const error = new ApiError(409, 'RULE_VIOLATION', 'T-003 cannot take this duty', {
      reasons: [{ code: 'MAX_TOTAL', message: 'T-003 already has 1 of 1 duties' }],
      suggestions: [suggestion],
    });
    expect(replacementRefusal(error)).toEqual({
      reasons: [{ code: 'MAX_TOTAL', message: 'T-003 already has 1 of 1 duties' }],
      suggestions: [suggestion],
    });
    expect(loadText(suggestion)).toBe('1 duty · 2 h');
  });

  it('gives null for any other error', () => {
    expect(replacementRefusal(new ApiError(409, 'DRAFT_OPEN', 'Draft open'))).toBeNull();
    expect(replacementRefusal(new Error('x'))).toBeNull();
  });
});

describe('approvedText', () => {
  const base: ApproveResponse = {
    request: { ...item, status: 'APPROVED', replacement: t4 },
    version: { id: 9, versionNo: 3 },
    standbyActivated: false,
    changedStaffIds: [1, 4],
    warning: null,
  };

  it('names the version and what happened to the seat', () => {
    expect(approvedText(base)).toBe(
      'Approved. Roster version 3 is published. Mr. Bilal Ahmed now covers the seat.',
    );
    expect(approvedText({ ...base, standbyActivated: true })).toMatch(/moved from standby/);
    expect(approvedText({ ...base, request: { ...base.request, replacement: null } })).toMatch(
      /left vacant/,
    );
  });
});

describe('timestampText', () => {
  it('shows the local date and time', () => {
    // Built from local parts, so the test passes in any timezone.
    const local = new Date(2026, 11, 16, 14, 5).toISOString();
    expect(timestampText(local)).toBe('Wed 16 Dec 2026, 14:05');
  });
});
