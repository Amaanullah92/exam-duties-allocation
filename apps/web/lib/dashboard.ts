// Coordinator dashboard helpers: turn the existing list endpoints into the dashboard's numbers.
// Every number is counted from what an endpoint returned; nothing is estimated.
import {
  rosterSummary,
  type DraftResponse,
  type SessionResponse,
  type VacanciesResponse,
} from './draft-roster';
import { pluralize } from './plural';
import type { SnapshotCounts, VersionRow } from './publishing';

/** The open draft (if any) and the newest published version (if any), from GET /rosters. */
export type RosterState = { draft: VersionRow | null; latestPublished: VersionRow | null };

/** Picks the draft and the highest published version number out of the versions list. */
export function rosterState(versions: VersionRow[]): RosterState {
  const draft = versions.find((v) => v.status === 'DRAFT') ?? null;
  const published = versions.filter((v) => v.status === 'PUBLISHED');
  const latestPublished = published.reduce<VersionRow | null>(
    (best, v) => (best === null || v.versionNo > best.versionNo ? v : best),
    null,
  );
  return { draft, latestPublished };
}

/** What the exam schedule asks for, from GET /sessions. */
export type ScheduleTotals = {
  sessions: number;
  days: number;
  sessionRooms: number;
  seats: number;
  standbyPositions: number;
};

/** Adds up sessions, exam days, rooms in use, required seats and standby positions. */
export function scheduleTotals(sessions: SessionResponse[]): ScheduleTotals {
  const rooms = sessions.flatMap((s) => s.sessionRooms);
  return {
    sessions: sessions.length,
    days: new Set(sessions.map((s) => s.date)).size,
    sessionRooms: rooms.length,
    seats: rooms.reduce((sum, r) => sum + r.required, 0),
    standbyPositions: sessions.reduce((sum, s) => sum + s.standbyCount, 0),
  };
}

/** Active and inactive staff, from GET /staff. */
export function staffTotals(staff: { active: boolean }[]): { active: number; inactive: number } {
  const active = staff.filter((s) => s.active).length;
  return { active, inactive: staff.length - active };
}

/**
 * Open places of one version. The draft is counted live; a published version uses the counts
 * frozen in its snapshot, so `conflicts` is null there (publish refuses a roster with conflicts).
 */
export type OpenPlaces = {
  source: 'draft' | 'published';
  versionNo: number;
  assignedSeats: number;
  openSeats: number;
  openStandby: number;
  conflicts: number | null;
};

/** Open places of the draft, counted with the draft page's own rosterSummary. */
export function draftPlaces(draft: DraftResponse, vacancies: VacanciesResponse): OpenPlaces {
  const summary = rosterSummary(draft, vacancies);
  return {
    source: 'draft',
    versionNo: draft.version.versionNo,
    assignedSeats: summary.assignedSeats,
    openSeats: summary.openSeats,
    openStandby: summary.openStandby,
    conflicts: summary.conflicts,
  };
}

/** Open places of a published version, from its snapshot counts. */
export function publishedPlaces(versionNo: number, counts: SnapshotCounts): OpenPlaces {
  return {
    source: 'published',
    versionNo,
    assignedSeats: counts.primary,
    openSeats: counts.openSeats,
    openStandby: counts.openStandby,
    conflicts: null,
  };
}

/** "Draft version 3 (live)" or "Version 2 (at publish)": where the open place numbers come from. */
export function placesSourceText(places: OpenPlaces): string {
  return places.source === 'draft'
    ? `Draft version ${places.versionNo} (live)`
    : `Version ${places.versionNo} (at publish)`;
}

/**
 * A warning when assigned plus open seats differ from the seats the sessions require now.
 * For a draft this means a room is over required or a session changed after Generate; for a
 * published version it means the sessions changed after publishing. Null when they agree.
 */
export function seatMismatch(places: OpenPlaces, requiredSeats: number): string | null {
  const held = places.assignedSeats + places.openSeats;
  if (held === requiredSeats) return null;
  const counted = `${pluralize(places.assignedSeats, 'assigned seat', 'assigned seats')} and ${places.openSeats} open`;
  const required = `the sessions now require ${pluralize(requiredSeats, 'seat', 'seats')}`;
  return places.source === 'draft'
    ? `Draft version ${places.versionNo} has ${counted}, but ${required}. Check the Draft roster page for rooms over required.`
    : `Version ${places.versionNo} had ${counted} when published, but ${required}. The sessions changed after publishing.`;
}
