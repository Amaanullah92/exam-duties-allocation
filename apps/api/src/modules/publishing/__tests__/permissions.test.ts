// Every publishing route is coordinator only (V9): staff get 403, no token gets 401,
// and the database is never touched in either case.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { staffAuth } from './fixtures';

// An empty client: any database call would throw and turn into a 500,
// so getting 401 or 403 proves the request stopped before the database.
jest.mock('../../../core/prisma', () => ({ prisma: {} }));

const app = createApp();

type Method = 'get' | 'post';
const routes: [Method, string][] = [
  ['get', '/api/rosters'],
  ['post', '/api/rosters/publish'],
  ['post', '/api/rosters/revise'],
  ['get', '/api/rosters/1'],
  ['get', '/api/rosters/1/vacancies'],
  ['get', '/api/rosters/1/view?by=staff'],
  ['get', '/api/rosters/1/export?format=pdf&by=staff'],
  ['get', '/api/changelog'],
];

describe.each(routes)('%s %s', (method, path) => {
  it('returns 403 for a staff user', async () => {
    const res = await request(app)[method](path).set('Authorization', staffAuth);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 401 without a token', async () => {
    const res = await request(app)[method](path);

    expect(res.status).toBe(401);
  });
});
