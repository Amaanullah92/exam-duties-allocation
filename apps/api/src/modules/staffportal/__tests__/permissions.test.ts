// /api/me routes are for staff only: the coordinator gets 403 and no token gets 401, before any
// database call.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import { coordinatorAuth, type MockDb } from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();

const routes: ['get' | 'post', string][] = [
  ['get', '/api/me/duties'],
  ['get', '/api/me/notifications'],
  ['post', '/api/me/notifications/1/read'],
  ['post', '/api/me/notifications/read-all'],
];

/** True when no mocked database method was called. */
function databaseUntouched(): boolean {
  const models = Object.values(db) as Record<string, jest.Mock>[];
  return models.every((model) => Object.values(model).every((fn) => fn.mock.calls.length === 0));
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe.each(routes)('%s %s', (method, path) => {
  it('gives 403 to the coordinator', async () => {
    const res = await request(app)[method](path).set('Authorization', coordinatorAuth);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(databaseUntouched()).toBe(true);
  });

  it('gives 401 without a token', async () => {
    const res = await request(app)[method](path);

    expect(res.status).toBe(401);
    expect(databaseUntouched()).toBe(true);
  });
});
