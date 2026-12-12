// Tests for the master data form helpers: text-to-JSON conversion, grouping and error placement.
import { ApiError } from '../api';
import {
  emptyUnavailabilityForm,
  groupSessionsByDate,
  parseTime,
  requiredText,
  roomBody,
  roomFormFrom,
  sessionBody,
  sessionFormFrom,
  sessionRoomBody,
  sessionRoomFormFrom,
  sessionTitle,
  splitApiError,
  staffBody,
  staffFormFrom,
  staffListPath,
  toNumberField,
  toOptionalNumberField,
  unavailabilityBody,
  unavailabilityTimeText,
  withoutFieldError,
  STAFF_FIELDS,
  UNAVAILABILITY_FIELDS,
  type ExamSession,
  type SessionRoom,
  type StaffMember,
} from '../masterdata';

const member: StaffMember = {
  id: 7,
  code: 'T-007',
  name: 'Ms. Sara Ali',
  designation: 'Lecturer',
  department: 'SE',
  maxDuties: 6,
  maxPerDay: 1,
  active: true,
  email: 't007@examduties.local',
};

function session(id: number, date: string, startMin: number, label: string | null = null) {
  return {
    id,
    date,
    startMin,
    endMin: startMin + 120,
    label,
    standbyCount: 1,
    sessionRooms: [],
  } satisfies ExamSession;
}

function sessionRoom(requiredOverride: number | null, required: number): SessionRoom {
  return {
    id: 1,
    sessionId: 1,
    roomId: 3,
    courseCode: 'CSC-201',
    courseTitle: 'Data Structures',
    requiredOverride,
    required,
    room: { id: 3, name: 'Computer Lab 1', type: 'LAB' },
  };
}

function validationError(details: unknown) {
  return new ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', details);
}

describe('parseTime', () => {
  it('turns HH:MM into minutes from midnight', () => {
    expect(parseTime('00:00')).toBe(0);
    expect(parseTime('09:30')).toBe(570);
    expect(parseTime('23:59')).toBe(1439);
  });

  it('returns null for text that is not a time of day', () => {
    expect(parseTime('')).toBeNull();
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('9:30')).toBeNull();
    expect(parseTime('12:60')).toBeNull();
    expect(parseTime('noon')).toBeNull();
  });
});

describe('number fields', () => {
  it('converts numeric text and leaves anything else for the API to explain', () => {
    expect(toNumberField('8')).toBe(8);
    expect(toNumberField(' 2 ')).toBe(2);
    expect(toNumberField('1.5')).toBe(1.5);
    expect(toNumberField('')).toBe('');
    expect(toNumberField('abc')).toBe('abc');
  });

  it('sends an empty optional number as null', () => {
    expect(toOptionalNumberField('')).toBeNull();
    expect(toOptionalNumberField('  ')).toBeNull();
    expect(toOptionalNumberField('3')).toBe(3);
  });
});

describe('staff helpers', () => {
  it('builds the list path with search and active filter', () => {
    expect(staffListPath('', 'all')).toBe('/staff');
    expect(staffListPath('  ali ', 'active')).toBe('/staff?search=ali&active=true');
    expect(staffListPath('', 'inactive')).toBe('/staff?active=false');
  });

  it('starts a new form with the default limits 8 and 2', () => {
    const form = staffFormFrom(null);
    expect(form.maxDuties).toBe('8');
    expect(form.maxPerDay).toBe('2');
    expect(form.code).toBe('');
  });

  it('fills the edit form from the member, without a password', () => {
    expect(staffFormFrom(member)).toMatchObject({ code: 'T-007', maxDuties: '6', password: '' });
  });

  it('sends the password only when creating', () => {
    const form = { ...staffFormFrom(member), password: 'secret123' };
    expect(staffBody(form, true)).toMatchObject({ password: 'secret123', maxDuties: 6 });
    expect(staffBody(form, false)).not.toHaveProperty('password');
  });

  it('passes the limits as numbers without checking them itself', () => {
    const form = { ...staffFormFrom(null), maxDuties: '2', maxPerDay: '5' };
    expect(staffBody(form, true)).toMatchObject({ maxDuties: 2, maxPerDay: 5 });
  });
});

describe('unavailabilityBody', () => {
  const base = emptyUnavailabilityForm();

  it('whole day sends only the date', () => {
    expect(unavailabilityBody({ ...base, date: '2027-01-11', startMin: '09:00' })).toEqual({
      mode: 'WHOLE_DAY',
      date: '2027-01-11',
    });
  });

  it('sessions mode sends the ticked ids and the note', () => {
    expect(
      unavailabilityBody({ ...base, mode: 'SESSIONS', sessionIds: [1, 3], note: 'Conference' }),
    ).toEqual({ mode: 'SESSIONS', sessionIds: [1, 3], note: 'Conference' });
  });

  it('range sends minutes, and leaves a missing time for the API to report', () => {
    expect(
      unavailabilityBody({
        ...base,
        mode: 'RANGE',
        date: '2027-01-12',
        startMin: '13:00',
        endMin: '',
      }),
    ).toEqual({ mode: 'RANGE', date: '2027-01-12', startMin: 780, endMin: '' });
  });

  it('describes whole days and partial ranges', () => {
    expect(unavailabilityTimeText({ startMin: 0, endMin: 1440 })).toBe('Whole day');
    expect(unavailabilityTimeText({ startMin: 540, endMin: 720 })).toBe('09:00–12:00');
  });
});

describe('room helpers', () => {
  it('starts as a classroom and sends an empty capacity as null', () => {
    const form = roomFormFrom(null);
    expect(form.type).toBe('CLASSROOM');
    expect(roomBody({ ...form, name: 'Room 9' })).toEqual({
      name: 'Room 9',
      type: 'CLASSROOM',
      capacity: null,
    });
  });

  it('fills from an existing room', () => {
    const room = { id: 1, name: 'Lab 2', type: 'LAB' as const, capacity: 30, defaultRequired: 2 };
    expect(roomFormFrom(room)).toEqual({ name: 'Lab 2', type: 'LAB', capacity: '30' });
  });
});

describe('session helpers', () => {
  it('starts with standby 1 and sends times as minutes and an empty label as null', () => {
    const form = {
      ...sessionFormFrom(null),
      date: '2027-01-11',
      startMin: '09:00',
      endMin: '11:00',
    };
    expect(form.standbyCount).toBe('1');
    expect(sessionBody(form)).toEqual({
      date: '2027-01-11',
      startMin: 540,
      endMin: 660,
      label: null,
      standbyCount: 1,
    });
  });

  it('fills the edit form with HH:MM times', () => {
    expect(sessionFormFrom(session(1, '2027-01-11', 540, 'Paper A'))).toMatchObject({
      startMin: '09:00',
      endMin: '11:00',
      label: 'Paper A',
    });
  });

  it('sends an empty override as null so the room type default applies again', () => {
    const form = sessionRoomFormFrom(sessionRoom(3, 3));
    expect(form.requiredOverride).toBe('3');
    expect(sessionRoomBody({ ...form, requiredOverride: '' })).toEqual({
      roomId: 3,
      courseCode: 'CSC-201',
      courseTitle: 'Data Structures',
      requiredOverride: null,
    });
  });

  it('groups sessions by date in the given order', () => {
    const days = groupSessionsByDate([
      session(1, '2027-01-11', 540),
      session(2, '2027-01-11', 840),
      session(3, '2027-01-12', 540),
    ]);
    expect(days.map((d) => [d.date, d.sessions.map((s) => s.id)])).toEqual([
      ['2027-01-11', [1, 2]],
      ['2027-01-12', [3]],
    ]);
    expect(groupSessionsByDate([])).toEqual([]);
  });

  it('writes a session title with the label only when set', () => {
    expect(sessionTitle(session(1, '2027-01-11', 540))).toBe('Mon 11 Jan 2027 · 09:00–11:00');
    expect(sessionTitle(session(1, '2027-01-11', 540, 'Paper A'))).toBe(
      'Mon 11 Jan 2027 · 09:00–11:00 · Paper A',
    );
  });

  it('says where the required count comes from', () => {
    expect(requiredText(sessionRoom(null, 2))).toBe('2 (Lab default)');
    expect(requiredText(sessionRoom(3, 3))).toBe('3 (override)');
  });
});

describe('splitApiError', () => {
  it('puts 400 details under the matching fields', () => {
    const error = validationError([
      { path: 'maxPerDay', message: 'Max duties per day cannot be more than max duties in total' },
      { path: 'email', message: 'Enter a valid email address' },
    ]);
    expect(splitApiError(error, STAFF_FIELDS)).toEqual({
      fields: {
        maxPerDay: 'Max duties per day cannot be more than max duties in total',
        email: 'Enter a valid email address',
      },
      alert: null,
    });
  });

  it('matches nested paths by their first part', () => {
    const error = validationError([
      { path: 'sessionIds.0', message: 'Session id must be a number' },
    ]);
    expect(splitApiError(error, UNAVAILABILITY_FIELDS).fields).toEqual({
      sessionIds: 'Session id must be a number',
    });
  });

  it('shows details for fields the form does not have as an alert', () => {
    const error = validationError([
      { path: 'endMin', message: 'End time must be after start time' },
      { path: 'mode', message: 'mode must be WHOLE_DAY, SESSIONS or RANGE' },
    ]);
    expect(splitApiError(error, UNAVAILABILITY_FIELDS)).toEqual({
      fields: { endMin: 'End time must be after start time' },
      alert: 'mode must be WHOLE_DAY, SESSIONS or RANGE',
    });
  });

  it('shows a 409 message as the alert', () => {
    const error = new ApiError(409, 'CONFLICT', 'Staff code T-014 is already used by Ms. Sara Ali');
    expect(splitApiError(error, STAFF_FIELDS)).toEqual({
      fields: {},
      alert: 'Staff code T-014 is already used by Ms. Sara Ali',
    });
  });

  it('shows a 400 without field details (unknown session id) as the alert', () => {
    const error = new ApiError(400, 'BAD_REQUEST', 'Session(s) not found: 42', {
      missingSessionIds: [42],
    });
    expect(splitApiError(error, UNAVAILABILITY_FIELDS).alert).toBe('Session(s) not found: 42');
  });

  it('shows a safe message for network and unknown errors', () => {
    const network = new ApiError(
      0,
      'NETWORK_ERROR',
      'Cannot reach the server. Is the API running?',
    );
    expect(splitApiError(network, STAFF_FIELDS).alert).toBe(
      'Cannot reach the server. Is the API running?',
    );
    expect(splitApiError(new Error('boom'), STAFF_FIELDS).alert).toBe(
      'Something went wrong. Please try again.',
    );
  });
});

describe('withoutFieldError', () => {
  const errors = {
    fields: {
      sessionIds: 'Pick at least one session',
      note: 'Note must be at most 200 characters',
    },
    alert: 'Something else',
  };

  it('removes only that field and keeps the alert', () => {
    expect(withoutFieldError(errors, 'sessionIds')).toEqual({
      fields: { note: 'Note must be at most 200 characters' },
      alert: 'Something else',
    });
    expect(errors.fields.sessionIds).toBe('Pick at least one session');
  });

  it('returns the same object when the field has no error, so React skips a re-render', () => {
    expect(withoutFieldError(errors, 'date')).toBe(errors);
  });
});
