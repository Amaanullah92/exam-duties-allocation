// Publish reads the draft, checks it for conflicts and counts vacancies inside its one transaction,
// so nothing can change between the check and the publish (R7). The answers stay as before.
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import {
  coordinatorAuth,
  fullRoster,
  nothingWritten,
  staff,
  useWorld,
  V1_ID,
  version,
  type MockDb,
} from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();

/** Records, for every read, whether it ran inside the $transaction callback. */
function trackReads() {
  let inTransaction = false;
  const outside: string[] = [];
  const transaction = db.$transaction.getMockImplementation()!;
  db.$transaction.mockImplementation(async (fn: (tx: MockDb) => unknown) => {
    inTransaction = true;
    try {
      return await transaction(fn);
    } finally {
      inTransaction = false;
    }
  });
  const reads: [string, jest.Mock][] = [
    ['rosterVersion.findFirst', db.rosterVersion.findFirst],
    ['staff.findMany', db.staff.findMany],
    ['assignment.findMany', db.assignment.findMany],
  ];
  for (const [name, mock] of reads) {
    // Every read here has an implementation by now (useWorld, or the test for staff).
    const impl = mock.getMockImplementation()!;
    mock.mockImplementation((...args: unknown[]) => {
      if (!inTransaction) outside.push(name);
      return impl(...args);
    });
  }
  return outside;
}

function publish() {
  return request(app).post('/api/rosters/publish').set('Authorization', coordinatorAuth);
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe('POST /api/rosters/publish runs every read inside its transaction', () => {
  it('publishes as before, with no read outside the transaction', async () => {
    useWorld(db, { versions: [version(V1_ID, 1)], rows: fullRoster(V1_ID) });
    // staff.findMany is a resolved value in useWorld; give it an implementation to wrap.
    const people = [1, 2, 3, 4, 5].map((id) => staff(id));
    db.staff.findMany.mockImplementation(() => Promise.resolve(people));
    const outside = trackReads();

    const res = await publish();

    expect(res.status).toBe(200);
    expect(res.body.version).toMatchObject({ versionNo: 1, status: 'PUBLISHED' });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(outside).toEqual([]);
  });

  it('refuses a row that breaks a rule from inside the transaction, and saves nothing', async () => {
    useWorld(db, { versions: [version(V1_ID, 1)], rows: fullRoster(V1_ID) });
    const people = [1, 2, 3, 4, 5].map((id) => staff(id, { active: id !== 2 }));
    db.staff.findMany.mockImplementation(() => Promise.resolve(people));
    const outside = trackReads();

    const res = await publish();

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DRAFT_HAS_CONFLICTS');
    expect(res.body.error.details.conflicts[0].assignment.staff.code).toBe('T-002');
    expect(outside).toEqual([]);
    expect(nothingWritten(db)).toBe(true);
  });
});
