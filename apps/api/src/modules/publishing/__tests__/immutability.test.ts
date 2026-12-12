// The service-level read-only guard (BR-11, V10): a published version can never be written to.
import { AppError } from '../../../core/errors';
import { prisma } from '../../../core/prisma';
import type { Db } from '../../allocation/roster-data';
import { assertVersionWritable, markPublished } from '../immutability';
import { draftV2, publishedV1, useWorld, V1_ID, V2_ID, type MockDb } from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const tx = prisma as unknown as Db;

beforeEach(() => {
  jest.resetAllMocks();
  useWorld(db, { versions: [publishedV1, draftV2], rows: [] });
});

describe('assertVersionWritable', () => {
  it('refuses a published version with 409 VERSION_PUBLISHED (V10)', async () => {
    await expect(assertVersionWritable(tx, V1_ID)).rejects.toMatchObject({
      status: 409,
      code: 'VERSION_PUBLISHED',
    });
  });

  it('allows the draft', async () => {
    await expect(assertVersionWritable(tx, V2_ID)).resolves.toMatchObject({ id: V2_ID });
  });

  it('gives 404 for an unknown version', async () => {
    await expect(assertVersionWritable(tx, 77)).rejects.toMatchObject({ status: 404 });
  });
});

describe('markPublished', () => {
  const fields = { publishedById: 1, publishedAt: new Date(), snapshot: {} };

  it('only updates a row that is still DRAFT', async () => {
    await markPublished(tx, draftV2 as never, fields);

    expect(db.rosterVersion.updateMany).toHaveBeenCalledWith({
      where: { id: V2_ID, status: 'DRAFT' },
      data: { status: 'PUBLISHED', ...fields },
    });
  });

  it('refuses when the row is already published, so a version is never published twice', async () => {
    db.rosterVersion.updateMany.mockResolvedValue({ count: 0 });

    const result = markPublished(tx, publishedV1 as never, fields);

    await expect(result).rejects.toBeInstanceOf(AppError);
    await expect(result).rejects.toMatchObject({ code: 'VERSION_PUBLISHED' });
  });
});
