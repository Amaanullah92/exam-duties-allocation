// Sessions and session rooms API tests: time validation, duplicate slots and rooms (409),
// the resolved required count, and refusing changes once a roster has duties there.
import request from 'supertest';
import { signToken } from '../../../core/auth';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';

jest.mock('../../../core/prisma', () => ({
  prisma: {
    $transaction: jest.fn(),
    examSession: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    sessionRoom: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    room: { findUnique: jest.fn() },
    assignment: { count: jest.fn() },
  },
}));

type Mocks<K extends string> = Record<K, jest.Mock>;
const db = prisma as unknown as {
  $transaction: jest.Mock;
  examSession: Mocks<'findMany' | 'findUnique' | 'create' | 'update' | 'delete'>;
  sessionRoom: Mocks<'findFirst' | 'findUnique' | 'create' | 'update' | 'delete' | 'deleteMany'>;
  room: Mocks<'findUnique'>;
  assignment: Mocks<'count'>;
};

const app = createApp();
const auth = `Bearer ${signToken({ userId: 1, role: 'COORDINATOR', staffId: null })}`;

const lab = { id: 3, name: 'Computer Lab 1', type: 'LAB', capacity: 30 };
const classroom = { id: 4, name: 'Room 101', type: 'CLASSROOM', capacity: 40 };

const morning = {
  id: 1,
  date: '2027-01-11',
  startMin: 540,
  endMin: 660,
  label: 'Day 1 Morning',
  standbyCount: 1,
  sessionRooms: [],
};

function sessionRoomRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 10,
    sessionId: 1,
    roomId: 3,
    courseCode: 'CSL-220',
    courseTitle: 'Database Systems Lab',
    requiredOverride: null,
    room: lab,
    ...overrides,
  };
}

// Answers findUnique by id or by the (date, startMin, endMin) slot.
function sessionsInDatabase(rows: (typeof morning)[]) {
  db.examSession.findUnique.mockImplementation(({ where }) => {
    const slot = where.date_startMin_endMin;
    const found = rows.find((s) =>
      slot
        ? s.date === slot.date && s.startMin === slot.startMin && s.endMin === slot.endMin
        : s.id === where.id,
    );
    return Promise.resolve(found ?? null);
  });
}

function errorPaths(res: request.Response): string[] {
  return res.body.error.details.map((d: { path: string }) => d.path);
}

beforeEach(() => {
  jest.resetAllMocks();
  db.examSession.findUnique.mockResolvedValue(null);
  db.sessionRoom.findUnique.mockResolvedValue(null);
  db.room.findUnique.mockResolvedValue(null);
  db.assignment.count.mockResolvedValue(0);
  db.$transaction.mockImplementation((steps: Promise<unknown>[]) => Promise.all(steps));
});

describe('POST /api/sessions', () => {
  const body = { date: '2027-01-11', startMin: 540, endMin: 660, label: 'Day 1 Morning' };

  it('creates a session with a default standby count of 1', async () => {
    db.examSession.create.mockResolvedValue(morning);

    const res = await request(app).post('/api/sessions').set('Authorization', auth).send(body);

    expect(res.status).toBe(201);
    expect(res.body).toEqual(morning);
    expect(db.examSession.create.mock.calls[0][0].data).toEqual({ ...body, standbyCount: 1 });
  });

  it.each([
    ['end before start', { startMin: 660, endMin: 540 }, 'endMin'],
    ['end equal to start', { startMin: 540, endMin: 540 }, 'endMin'],
    ['end after 24:00', { endMin: 1441 }, 'endMin'],
    ['start at 24:00', { startMin: 1440, endMin: 1440 }, 'startMin'],
    ['an impossible date', { date: '2027-02-30' }, 'date'],
    ['a negative standby count', { standbyCount: -1 }, 'standbyCount'],
    ['minutes as text', { startMin: '09:00' }, 'startMin'],
  ])('returns 400 for %s', async (_label, change, path) => {
    const res = await request(app)
      .post('/api/sessions')
      .set('Authorization', auth)
      .send({ ...body, ...change });

    expect(res.status).toBe(400);
    expect(errorPaths(res)).toContain(path);
    expect(db.examSession.create).not.toHaveBeenCalled();
  });

  it('returns 409 when the same time slot already exists', async () => {
    sessionsInDatabase([morning]);

    const res = await request(app).post('/api/sessions').set('Authorization', auth).send(body);

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe(
      'A session with this date, start time and end time already exists',
    );
  });
});

describe('GET /api/sessions', () => {
  it('returns sessions with the resolved required count of each room', async () => {
    db.examSession.findMany.mockResolvedValue([
      {
        ...morning,
        sessionRooms: [
          sessionRoomRow(),
          sessionRoomRow({ id: 11, roomId: 4, room: classroom, requiredOverride: 3 }),
        ],
      },
    ]);

    const res = await request(app).get('/api/sessions?date=2027-01-11').set('Authorization', auth);

    expect(res.status).toBe(200);
    const [lab1, room101] = res.body[0].sessionRooms;
    expect(lab1.required).toBe(2); // LAB default
    expect(room101.required).toBe(3); // override wins over the CLASSROOM default of 1
    expect(db.examSession.findMany.mock.calls[0][0].where).toEqual({ date: '2027-01-11' });
  });

  it('returns 400 for a bad date filter', async () => {
    const res = await request(app).get('/api/sessions?date=tomorrow').set('Authorization', auth);

    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown session', async () => {
    const res = await request(app).get('/api/sessions/99').set('Authorization', auth);

    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/sessions/:id', () => {
  it('checks the merged time range when only one end is sent', async () => {
    sessionsInDatabase([morning]);

    const res = await request(app)
      .patch('/api/sessions/1')
      .set('Authorization', auth)
      .send({ endMin: 500 });

    expect(res.status).toBe(400);
    expect(errorPaths(res)).toEqual(['endMin']);
  });

  it('refuses a time change once a roster has duties in the session', async () => {
    sessionsInDatabase([morning]);
    db.assignment.count.mockResolvedValue(4);

    const res = await request(app)
      .patch('/api/sessions/1')
      .set('Authorization', auth)
      .send({ startMin: 600, endMin: 720 });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe(
      'The date and time of this session cannot change: 4 duty assignment(s) in roster versions use it',
    );
    expect(db.examSession.update).not.toHaveBeenCalled();
  });

  it('still allows label and standby changes when duties exist', async () => {
    sessionsInDatabase([morning]);
    db.assignment.count.mockResolvedValue(4);
    db.examSession.update.mockResolvedValue({ ...morning, standbyCount: 2 });

    const res = await request(app)
      .patch('/api/sessions/1')
      .set('Authorization', auth)
      .send({ standbyCount: 2, label: 'Morning' });

    expect(res.status).toBe(200);
    expect(db.assignment.count).not.toHaveBeenCalled();
  });

  it('returns 409 when moved onto a slot another session has', async () => {
    const other = { ...morning, id: 2, startMin: 720, endMin: 840 };
    sessionsInDatabase([morning, other]);

    const res = await request(app)
      .patch('/api/sessions/1')
      .set('Authorization', auth)
      .send({ startMin: 720, endMin: 840 });

    expect(res.status).toBe(409);
  });
});

describe('DELETE /api/sessions/:id', () => {
  it('deletes the session and its rooms in one transaction', async () => {
    sessionsInDatabase([morning]);

    const res = await request(app).delete('/api/sessions/1').set('Authorization', auth);

    expect(res.status).toBe(204);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(db.sessionRoom.deleteMany).toHaveBeenCalledWith({ where: { sessionId: 1 } });
    expect(db.examSession.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });

  it('returns 409 when a roster has duties in the session', async () => {
    sessionsInDatabase([morning]);
    db.assignment.count.mockResolvedValue(1);

    const res = await request(app).delete('/api/sessions/1').set('Authorization', auth);

    expect(res.status).toBe(409);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown session', async () => {
    const res = await request(app).delete('/api/sessions/99').set('Authorization', auth);

    expect(res.status).toBe(404);
  });
});

describe('session rooms', () => {
  const body = { roomId: 3, courseCode: ' csl-220 ', courseTitle: 'Database Systems Lab' };

  beforeEach(() => {
    sessionsInDatabase([morning]);
    db.room.findUnique.mockImplementation(({ where }) =>
      Promise.resolve([lab, classroom].find((r) => r.id === where.id) ?? null),
    );
  });

  it('adds a room and returns the room type default as required', async () => {
    db.sessionRoom.create.mockResolvedValue(sessionRoomRow());

    const res = await request(app)
      .post('/api/sessions/1/rooms')
      .set('Authorization', auth)
      .send(body);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ requiredOverride: null, required: 2 });
    expect(db.sessionRoom.create.mock.calls[0][0].data).toEqual({
      roomId: 3,
      courseCode: 'CSL-220',
      courseTitle: 'Database Systems Lab',
      sessionId: 1,
    });
  });

  it('returns the override as required when one is set', async () => {
    db.sessionRoom.create.mockResolvedValue(sessionRoomRow({ requiredOverride: 1 }));

    const res = await request(app)
      .post('/api/sessions/1/rooms')
      .set('Authorization', auth)
      .send({ ...body, requiredOverride: 1 });

    expect(res.status).toBe(201);
    expect(res.body.required).toBe(1);
  });

  it('returns 409 when the room is already in the session', async () => {
    db.sessionRoom.findUnique.mockResolvedValue(sessionRoomRow());

    const res = await request(app)
      .post('/api/sessions/1/rooms')
      .set('Authorization', auth)
      .send(body);

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('This room is already used in this session');
    expect(db.sessionRoom.create).not.toHaveBeenCalled();
  });

  it('returns 400 for a room that does not exist', async () => {
    const res = await request(app)
      .post('/api/sessions/1/rooms')
      .set('Authorization', auth)
      .send({ ...body, roomId: 77 });

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ code: 'BAD_REQUEST', message: 'Room 77 does not exist' });
  });

  it('returns 404 for a session that does not exist', async () => {
    const res = await request(app)
      .post('/api/sessions/99/rooms')
      .set('Authorization', auth)
      .send(body);

    expect(res.status).toBe(404);
  });

  it.each([
    ['a zero override', { requiredOverride: 0 }, 'requiredOverride'],
    ['a missing course code', { courseCode: '' }, 'courseCode'],
    ['a text room id', { roomId: 'lab' }, 'roomId'],
  ])('returns 400 for %s', async (_label, change, path) => {
    const res = await request(app)
      .post('/api/sessions/1/rooms')
      .set('Authorization', auth)
      .send({ ...body, ...change });

    expect(res.status).toBe(400);
    expect(errorPaths(res)).toEqual([path]);
  });

  it('clears the override with null and goes back to the default', async () => {
    db.sessionRoom.findFirst.mockResolvedValue(sessionRoomRow({ requiredOverride: 1 }));
    db.sessionRoom.update.mockResolvedValue(sessionRoomRow());

    const res = await request(app)
      .patch('/api/sessions/1/rooms/10')
      .set('Authorization', auth)
      .send({ requiredOverride: null });

    expect(res.status).toBe(200);
    expect(res.body.required).toBe(2);
  });

  it('returns 409 when moved to a room the session already uses', async () => {
    db.sessionRoom.findFirst.mockResolvedValue(sessionRoomRow());
    db.sessionRoom.findUnique.mockResolvedValue(sessionRoomRow({ id: 11, roomId: 4 }));

    const res = await request(app)
      .patch('/api/sessions/1/rooms/10')
      .set('Authorization', auth)
      .send({ roomId: 4 });

    expect(res.status).toBe(409);
  });

  it('returns 404 for a session room of another session', async () => {
    db.sessionRoom.findFirst.mockResolvedValue(null);

    const res = await request(app)
      .patch('/api/sessions/1/rooms/10')
      .set('Authorization', auth)
      .send({ courseTitle: 'New title' });

    expect(res.status).toBe(404);
    expect(db.sessionRoom.findFirst).toHaveBeenCalledWith({ where: { id: 10, sessionId: 1 } });
  });

  it('removes a session room with no duties', async () => {
    db.sessionRoom.findFirst.mockResolvedValue(sessionRoomRow());

    const res = await request(app).delete('/api/sessions/1/rooms/10').set('Authorization', auth);

    expect(res.status).toBe(204);
    expect(db.sessionRoom.delete).toHaveBeenCalledWith({ where: { id: 10 } });
  });

  it('returns 409 when removing a session room that has duties', async () => {
    db.sessionRoom.findFirst.mockResolvedValue(sessionRoomRow());
    db.assignment.count.mockResolvedValue(2);

    const res = await request(app).delete('/api/sessions/1/rooms/10').set('Authorization', auth);

    expect(res.status).toBe(409);
    expect(db.sessionRoom.delete).not.toHaveBeenCalled();
  });
});
