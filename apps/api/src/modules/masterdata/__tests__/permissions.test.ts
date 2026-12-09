// Every master data route is coordinator only (V9): staff get 403, no token gets 401,
// and the database is never touched in either case.
import request from 'supertest';
import { signToken } from '../../../core/auth';
import { createApp } from '../../../core/app';

// An empty client: any database call would throw and turn into a 500,
// so getting 401 or 403 proves the request stopped before the database.
jest.mock('../../../core/prisma', () => ({ prisma: {} }));

const app = createApp();
const staffAuth = `Bearer ${signToken({ userId: 2, role: 'STAFF', staffId: 7 })}`;

type Method = 'get' | 'post' | 'patch' | 'delete';
const routes: [Method, string][] = [
  ['get', '/api/staff'],
  ['get', '/api/staff/7'],
  ['post', '/api/staff'],
  ['patch', '/api/staff/7'],
  ['post', '/api/staff/7/deactivate'],
  ['post', '/api/staff/7/reactivate'],
  ['get', '/api/staff/7/unavailability'],
  ['post', '/api/staff/7/unavailability'],
  ['delete', '/api/staff/7/unavailability/1'],
  ['get', '/api/rooms'],
  ['post', '/api/rooms'],
  ['patch', '/api/rooms/1'],
  ['delete', '/api/rooms/1'],
  ['get', '/api/sessions'],
  ['get', '/api/sessions/1'],
  ['post', '/api/sessions'],
  ['patch', '/api/sessions/1'],
  ['delete', '/api/sessions/1'],
  ['get', '/api/sessions/1/rooms'],
  ['post', '/api/sessions/1/rooms'],
  ['patch', '/api/sessions/1/rooms/1'],
  ['delete', '/api/sessions/1/rooms/1'],
];

describe.each(routes)('%s %s', (method, path) => {
  it('returns 403 for a staff user', async () => {
    const res = await request(app)[method](path).set('Authorization', staffAuth).send({});

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 401 without a token', async () => {
    const res = await request(app)[method](path).send({});

    expect(res.status).toBe(401);
  });
});

it('leaves routes outside master data unaffected by the coordinator guard', async () => {
  // /api/auth/check/staff is staff only; a guard mounted on all of /api would refuse it.
  const res = await request(app).get('/api/auth/check/staff').set('Authorization', staffAuth);

  expect(res.status).toBe(200);
});
