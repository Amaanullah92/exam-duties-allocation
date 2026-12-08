// Rooms API tests: create, duplicate names (409), validation, and delete only when unused.
import request from 'supertest';
import { signToken } from '../../../core/auth';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';

jest.mock('../../../core/prisma', () => ({
  prisma: {
    room: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    sessionRoom: { count: jest.fn() },
  },
}));

const db = prisma as unknown as {
  room: Record<'findMany' | 'findUnique' | 'create' | 'update' | 'delete', jest.Mock>;
  sessionRoom: { count: jest.Mock };
};

const app = createApp();
const auth = `Bearer ${signToken({ userId: 1, role: 'COORDINATOR', staffId: null })}`;

const lab = { id: 3, name: 'Computer Lab 1', type: 'LAB', capacity: 30 };

// Answers findUnique by id or by name, the two ways the service looks rooms up.
function roomsInDatabase(rows: (typeof lab)[]) {
  db.room.findUnique.mockImplementation(({ where }) =>
    Promise.resolve(rows.find((r) => r.id === where.id || r.name === where.name) ?? null),
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  db.room.findUnique.mockResolvedValue(null);
});

describe('POST /api/rooms', () => {
  it('creates a room and shows the default required count for its type', async () => {
    db.room.create.mockResolvedValue(lab);

    const res = await request(app)
      .post('/api/rooms')
      .set('Authorization', auth)
      .send({ name: ' Computer Lab 1 ', type: 'LAB', capacity: 30 });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ...lab, defaultRequired: 2 });
    expect(db.room.create).toHaveBeenCalledWith({
      data: { name: 'Computer Lab 1', type: 'LAB', capacity: 30 },
    });
  });

  it('returns 409 for a name that is already used', async () => {
    roomsInDatabase([lab]);

    const res = await request(app)
      .post('/api/rooms')
      .set('Authorization', auth)
      .send({ name: 'Computer Lab 1', type: 'LAB' });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('A room named "Computer Lab 1" already exists');
    expect(db.room.create).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown type', { name: 'Hall', type: 'AUDITORIUM' }, 'type'],
    ['a missing name', { type: 'LAB' }, 'name'],
    ['zero capacity', { name: 'Hall', type: 'CLASSROOM', capacity: 0 }, 'capacity'],
  ])('returns 400 for %s', async (_label, body, path) => {
    const res = await request(app).post('/api/rooms').set('Authorization', auth).send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual([path]);
  });
});

describe('GET /api/rooms', () => {
  it('lists rooms with their default required count', async () => {
    db.room.findMany.mockResolvedValue([
      lab,
      { ...lab, id: 4, name: 'Room 101', type: 'CLASSROOM' },
    ]);

    const res = await request(app).get('/api/rooms').set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.map((r: { defaultRequired: number }) => r.defaultRequired)).toEqual([2, 1]);
  });
});

describe('PATCH /api/rooms/:id', () => {
  it('updates a room', async () => {
    roomsInDatabase([lab]);
    db.room.update.mockResolvedValue({ ...lab, capacity: null });

    const res = await request(app)
      .patch('/api/rooms/3')
      .set('Authorization', auth)
      .send({ capacity: null });

    expect(res.status).toBe(200);
    expect(db.room.update).toHaveBeenCalledWith({ where: { id: 3 }, data: { capacity: null } });
  });

  it('returns 404 for an unknown room', async () => {
    const res = await request(app)
      .patch('/api/rooms/99')
      .set('Authorization', auth)
      .send({ capacity: 10 });

    expect(res.status).toBe(404);
  });

  it("returns 409 when the new name is another room's", async () => {
    roomsInDatabase([lab, { ...lab, id: 4, name: 'Room 101' }]);

    const res = await request(app)
      .patch('/api/rooms/3')
      .set('Authorization', auth)
      .send({ name: 'Room 101' });

    expect(res.status).toBe(409);
  });
});

describe('DELETE /api/rooms/:id', () => {
  it('deletes a room no session uses', async () => {
    roomsInDatabase([lab]);
    db.sessionRoom.count.mockResolvedValue(0);

    const res = await request(app).delete('/api/rooms/3').set('Authorization', auth);

    expect(res.status).toBe(204);
    expect(db.room.delete).toHaveBeenCalledWith({ where: { id: 3 } });
  });

  it('returns 409 when a session uses the room', async () => {
    roomsInDatabase([lab]);
    db.sessionRoom.count.mockResolvedValue(2);

    const res = await request(app).delete('/api/rooms/3').set('Authorization', auth);

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe(
      'Room "Computer Lab 1" is used in 2 session(s). Remove it from those sessions first.',
    );
    expect(db.room.delete).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown room', async () => {
    const res = await request(app).delete('/api/rooms/99').set('Authorization', auth);

    expect(res.status).toBe(404);
  });
});
