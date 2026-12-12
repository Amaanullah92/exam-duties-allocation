// /api/me/notifications: list (own only, unread first), mark one read, mark all read.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import { unreadFirst } from '../notifications.service';
import { ME, myAuth, notification, OTHER, type MockDb } from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();
const READ_AT = new Date('2026-12-12T08:00:00Z');

beforeEach(() => {
  jest.resetAllMocks();
});

describe('GET /api/me/notifications', () => {
  it('lists only the caller’s notifications, unread first, with the unread count', async () => {
    // Newest first from the database: 3 (read), 2 (unread), 1 (unread).
    db.notification.findMany.mockResolvedValue([
      notification(3, ME, READ_AT),
      notification(2, ME),
      notification(1, ME),
    ]);
    db.notification.count.mockResolvedValue(2);

    const res = await request(app).get('/api/me/notifications').set('Authorization', myAuth);

    expect(res.status).toBe(200);
    expect(db.notification.findMany.mock.calls[0][0].where).toEqual({ staffId: ME });
    expect(db.notification.count).toHaveBeenCalledWith({ where: { staffId: ME, readAt: null } });
    expect(res.body.items.map((n: { id: number }) => n.id)).toEqual([2, 1, 3]);
    expect(res.body.items[0]).toEqual({
      id: 2,
      message: 'Message 2',
      versionId: 5,
      createdAt: '2026-12-12T10:00:00.000Z',
      readAt: null,
    });
    expect(res.body.unreadCount).toBe(2);
  });
});

describe('POST /api/me/notifications/:id/read', () => {
  function markRead(id: string) {
    return request(app).post(`/api/me/notifications/${id}/read`).set('Authorization', myAuth);
  }

  it('marks the caller’s own notification as read', async () => {
    db.notification.findFirst.mockResolvedValue(notification(4, ME));
    db.notification.update.mockImplementation(({ data }) =>
      Promise.resolve({ ...notification(4, ME), ...data }),
    );

    const res = await markRead('4');

    expect(res.status).toBe(200);
    expect(db.notification.findFirst).toHaveBeenCalledWith({ where: { id: 4, staffId: ME } });
    expect(db.notification.update.mock.calls[0][0].where).toEqual({ id: 4 });
    expect(res.body.readAt).not.toBeNull();
  });

  it('gives 404 for another staff member’s notification and changes nothing', async () => {
    // The lookup is scoped to the caller, so OTHER's row is simply not found.
    db.notification.findFirst.mockResolvedValue(null);

    const res = await markRead('9');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(db.notification.findFirst).toHaveBeenCalledWith({ where: { id: 9, staffId: ME } });
    expect(db.notification.update).not.toHaveBeenCalled();
  });

  it('keeps the first read time when marked again', async () => {
    db.notification.findFirst.mockResolvedValue(notification(4, ME, READ_AT));

    const res = await markRead('4');

    expect(res.status).toBe(200);
    expect(res.body.readAt).toBe(READ_AT.toISOString());
    expect(db.notification.update).not.toHaveBeenCalled();
  });

  it('gives 400 for an id that is not a number', async () => {
    const res = await markRead('abc');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(db.notification.findFirst).not.toHaveBeenCalled();
  });
});

describe('POST /api/me/notifications/read-all', () => {
  it('marks only the caller’s unread notifications as read', async () => {
    db.notification.updateMany.mockResolvedValue({ count: 3 });

    const res = await request(app)
      .post('/api/me/notifications/read-all')
      .set('Authorization', myAuth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ updated: 3 });
    const call = db.notification.updateMany.mock.calls[0][0];
    expect(call.where).toEqual({ staffId: ME, readAt: null });
    expect(call.data.readAt).toBeInstanceOf(Date);
  });
});

describe('unreadFirst', () => {
  it('moves unread items to the top and keeps each group in order', () => {
    const items = [
      notification(5, OTHER, READ_AT),
      notification(4, OTHER),
      notification(3, OTHER, READ_AT),
      notification(2, OTHER),
    ];
    expect(unreadFirst(items).map((n) => n.id)).toEqual([4, 2, 5, 3]);
  });
});
