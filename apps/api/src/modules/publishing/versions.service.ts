// Reading roster versions: the versions list, one version's assignments, its roster views and its vacancies.
// Published versions are read from their frozen snapshot; the draft is read live.
import { prisma } from '../../core/prisma';
import { versionView } from '../allocation/draft';
import { loadRosterData } from '../allocation/roster-data';
import { describeAssignment } from '../allocation/roster-views';
import { listVacancies } from '../allocation/vacancies.service';
import { requireVersion } from './immutability';
import { groupRoster, type RosterViewBy } from './roster-view';
import { countVacancies, readSnapshot } from './snapshot';

/** Who published a version: the linked staff name, or the email for the coordinator account. */
const publisherSelect = { id: true, email: true, staff: { select: { name: true } } } as const;

type Person = { id: number; email: string; staff: { name: string } | null };

/** A user as the screens show them: id and a readable name. */
export function personView(user: Person) {
  return { id: user.id, name: user.staff?.name ?? user.email };
}

/**
 * Every version, newest first, with its status, dates, publisher, assignment count and
 * vacancy count. Published counts come from the snapshot; only the draft is counted live.
 */
export async function listVersions() {
  const versions = await prisma.rosterVersion.findMany({
    orderBy: { versionNo: 'desc' },
    include: {
      publishedBy: { select: publisherSelect },
      _count: { select: { assignments: true } },
    },
  });

  return Promise.all(
    versions.map(async (v) => ({
      ...versionView(v),
      publishedAt: v.publishedAt,
      publishedBy: v.publishedBy ? personView(v.publishedBy) : null,
      assignmentCount: v._count.assignments,
      vacancyCount: await vacancyCount(v.id, v.status, v.snapshot),
    })),
  );
}

async function vacancyCount(versionId: number, status: string, snapshot: unknown) {
  const frozen = readSnapshot(snapshot);
  if (status === 'PUBLISHED' && frozen) {
    return frozen.counts.openSeats + frozen.counts.openStandby;
  }
  const live = await countVacancies(versionId);
  return live.openSeats + live.openStandby;
}

/**
 * One version with its assignments. A published version is read from its snapshot, so it shows
 * names and rooms exactly as they were when it was published. 404 if the id is unknown.
 */
export async function getVersion(versionId: number) {
  const version = await requireVersion(prisma, versionId);
  const frozen = readSnapshot(version.snapshot);
  const header = { ...versionView(version), publishedAt: version.publishedAt };

  if (version.status === 'PUBLISHED' && frozen) {
    return { version: header, counts: frozen.counts, assignments: frozen.assignments };
  }
  const data = await loadRosterData(prisma, versionId);
  return {
    version: header,
    counts: null,
    assignments: data.assignmentRows.map((row) => describeAssignment(data, row)),
  };
}

/**
 * One version grouped by staff, date or room (FR-10). It reads the same assignments as getVersion,
 * so a published version is grouped from its snapshot. The exports reuse this.
 */
export async function getRosterView(versionId: number, by: RosterViewBy) {
  const { version, counts, assignments } = await getVersion(versionId);
  return { version, counts, ...groupRoster(assignments, by) };
}

/** Open seats and standby positions of any version, from the allocation module (404 if unknown). */
export async function listVersionVacancies(versionId: number) {
  await requireVersion(prisma, versionId);
  return listVacancies(versionId);
}
