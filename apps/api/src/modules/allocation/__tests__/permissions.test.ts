// Every draft roster route is coordinator only (V9): staff get 403, no token gets 401,
// and the database is never touched in either case.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { staffAuth } from './fixtures';

// An empty client: any database call would throw and turn into a 500,
// so getting 401 or 403 proves the request stopped before the database.
jest.mock('../../../core/prisma', () => ({ prisma: {} }));

const app = createApp();

type Method = 'get' | 'post' | 'patch' | 'delete';
const routes: [Method, string][] = [
  ['get', '/api/rosters/draft'],
  ['post', '/api/rosters/draft/generate'],
  ['get', '/api/rosters/draft/vacancies'],
  ['get', '/api/rosters/draft/candidates?kind=PRIMARY&sessionRoomId=1'],
  ['post', '/api/rosters/draft/assignments'],
  ['patch', '/api/rosters/draft/assignments/1'],
  ['delete', '/api/rosters/draft/assignments/1'],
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
