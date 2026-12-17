// quickRevision: revise, one change and publish in a single transaction, and the refusals that
// save nothing.
import { prisma } from '../../../core/prisma';
import { quickRevision } from '../quick-revision';
import {
  draftV2,
  fullRoster,
  loggedRows,
  nothingWritten,
  publishedV1,
  useWorld,
  V1_ID,
  version,
  type MockDb,
} from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;

type Row = ReturnType<typeof fullRoster>[number];

/** useWorld, plus a create and createMany that store what they write so later reads see it. */
function useLiveWorld(versions = [publishedV1], rows: Row[] = fullRoster(V1_ID)) {
  const world = { versions: [...versions], rows: [...rows] };
  useWorld(db, world);
  db.rosterVersion.create.mockImplementation(({ data }) => {
    const created = version(99, data.versionNo, data);
    world.versions.push(created);
    return Promise.resolve(created);
  });
  let nextId = 500;
  db.assignment.createMany.mockImplementation(({ data }) => {
    for (const r of data) world.rows.push({ id: nextId++, ...r });
    return Promise.resolve({ count: data.length });
  });
  return world;
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe('quickRevision', () => {
  it('revises, applies the change to the new draft and publishes it in one transaction', async () => {
    const world = useLiveWorld();
    // The change: T-001 leaves R30 (session 3).
    const change = jest.fn(async (_tx: unknown, draft: { id: number; versionNo: number }) => {
      world.rows = world.rows.filter(
        (r) => !(r.versionId === draft.id && r.staffId === 1 && r.sessionRoomId === 30),
      );
      return { removed: 1 };
    });

    const result = await quickRevision(1, change);

    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith(db, { id: 99, versionNo: 2 });
    expect(db.rosterVersion.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 99, status: 'DRAFT' } }),
    );
    expect(result.change).toEqual({ removed: 1 });
    expect(result.version).toMatchObject({ id: 99, versionNo: 2, status: 'PUBLISHED' });
    expect(result.changedStaffIds).toEqual([1]);
    expect(result.warning).toEqual({ openSeats: 1, openStandby: 0 });
    expect(loggedRows(db).map((r) => r.action)).toEqual(['DRAFT_CREATED', 'VERSION_PUBLISHED']);
    expect(db.notification.createMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({ staffId: 1, versionId: 99 }),
    ]);
  });

  it('refuses with 409 DRAFT_EXISTS and saves nothing when a draft is open', async () => {
    useLiveWorld([publishedV1, draftV2]);
    const change = jest.fn();

    await expect(quickRevision(1, change)).rejects.toMatchObject({
      status: 409,
      code: 'DRAFT_EXISTS',
    });
    expect(change).not.toHaveBeenCalled();
    expect(nothingWritten(db)).toBe(true);
  });

  it('does not publish when the change throws', async () => {
    useLiveWorld();
    const failure = new Error('rule broken');

    await expect(quickRevision(1, () => Promise.reject(failure))).rejects.toBe(failure);
    expect(db.rosterVersion.updateMany).not.toHaveBeenCalled();
    expect(db.notification.createMany).not.toHaveBeenCalled();
  });

  it('turns a unique-index race into 409 CONFLICT', async () => {
    useLiveWorld();
    db.$transaction.mockRejectedValue({ code: 'P2002' });

    await expect(quickRevision(1, jest.fn())).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
    });
  });
});
