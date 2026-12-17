'use client';

// Coordinator dashboard: roster status, open places, master data totals, pending cancellations
// and the latest change log rows. Each part reads an existing endpoint and loads on its own.
import Link from 'next/link';
import { useMemo } from 'react';
import { Card, CardContent, PageHeader } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import type { CancellationItem } from '@/lib/cancellations';
import {
  draftPlaces,
  publishedPlaces,
  rosterState,
  scheduleTotals,
  staffTotals,
  type OpenPlaces,
} from '@/lib/dashboard';
import type { DraftResponse, SessionResponse, VacanciesResponse } from '@/lib/draft-roster';
import type { StaffMember } from '@/lib/masterdata';
import { pluralize } from '@/lib/plural';
import {
  buildLookups,
  type ChangeLogPage,
  type VersionResponse,
  type VersionRow,
} from '@/lib/publishing';
import { ChangeLogTable } from './changelog/_components/ChangeLogTable';
import { RosterSection } from './_dashboard/RosterSection';
import { LoadingLine, SectionError, Tile } from './_dashboard/Tile';
import { useLoad } from './_dashboard/useLoad';

const RECENT_CHANGES = 5;

/** Versions, then the draft's live open places or, without a draft, the latest snapshot's. */
async function loadRoster() {
  const versions = await apiFetch<VersionRow[]>('/rosters');
  const state = rosterState(versions);
  let places: OpenPlaces | null = null;
  if (state.draft) {
    const draft = await apiFetch<DraftResponse | null>('/rosters/draft');
    // Vacancies answer 409 NO_DRAFT without a draft, so they are only asked for when one exists.
    if (draft)
      places = draftPlaces(draft, await apiFetch<VacanciesResponse>('/rosters/draft/vacancies'));
  } else if (state.latestPublished) {
    const version = await apiFetch<VersionResponse>(`/rosters/${state.latestPublished.id}`);
    if (version.counts) places = publishedPlaces(version.version.versionNo, version.counts);
  }
  return { versions, state, places };
}

const loadStaff = () => apiFetch<StaffMember[]>('/staff');
const loadSessions = () => apiFetch<SessionResponse[]>('/sessions');
const loadPending = () => apiFetch<CancellationItem[]>('/cancellations?status=PENDING');
const loadChanges = () => apiFetch<ChangeLogPage>(`/changelog?pageSize=${RECENT_CHANGES}`);

/** The coordinator's home page. */
export default function CoordinatorDashboardPage() {
  const roster = useLoad(loadRoster);
  const staff = useLoad(loadStaff);
  const sessions = useLoad(loadSessions);
  const pending = useLoad(loadPending);
  const changes = useLoad(loadChanges);

  const schedule = sessions.data ? scheduleTotals(sessions.data) : null;
  const people = staff.data ? staffTotals(staff.data) : null;
  // Names for the change descriptions; whatever has not loaded yet just stays an id.
  const lookups = useMemo(
    () => buildLookups(staff.data ?? [], roster.data?.versions ?? [], sessions.data ?? []),
    [staff.data, roster.data, sessions.data],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Where the roster stands: published version, draft, open places and what needs attention."
      />

      {roster.error ? (
        <SectionError what="the roster status" message={roster.error} retry={roster.reload} />
      ) : roster.data ? (
        <RosterSection
          state={roster.data.state}
          places={roster.data.places}
          requiredSeats={schedule?.seats ?? null}
        />
      ) : (
        <LoadingLine text="Loading the roster status…" />
      )}

      <section className="space-y-3" aria-labelledby="schedule-heading">
        <h2 id="schedule-heading" className="text-base font-semibold text-slate-900">
          Staff, schedule and requests
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile
            label="Active staff"
            value={people?.active ?? null}
            note={people ? `${people.inactive} inactive` : undefined}
            href="/coordinator/staff"
            linkText="Staff"
          />
          <Tile
            label="Sessions"
            value={schedule?.sessions ?? null}
            note={
              schedule
                ? `${pluralize(schedule.days, 'exam day', 'exam days')}, ${pluralize(schedule.sessionRooms, 'room', 'rooms')} in use`
                : undefined
            }
            href="/coordinator/sessions"
            linkText="Sessions"
          />
          <Tile
            label="Seats required"
            value={schedule?.seats ?? null}
            note={
              schedule
                ? `plus ${pluralize(schedule.standbyPositions, 'standby position', 'standby positions')}`
                : undefined
            }
          />
          <Tile
            label="Pending cancellations"
            value={pending.data?.length ?? null}
            attention={(pending.data?.length ?? 0) > 0}
            note={
              pending.data
                ? pending.data.length > 0
                  ? 'Waiting for a decision'
                  : 'Nothing to decide'
                : undefined
            }
            href="/coordinator/cancellations"
            linkText="Review requests"
          />
        </div>
        {staff.error && (
          <SectionError what="the staff" message={staff.error} retry={staff.reload} />
        )}
        {sessions.error && (
          <SectionError what="the sessions" message={sessions.error} retry={sessions.reload} />
        )}
        {pending.error && (
          <SectionError
            what="the cancellation requests"
            message={pending.error}
            retry={pending.reload}
          />
        )}
      </section>

      <section className="space-y-3" aria-labelledby="changes-heading">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="changes-heading" className="text-base font-semibold text-slate-900">
            Recent changes
          </h2>
          <Link
            href="/coordinator/changelog"
            className="text-sm font-medium text-indigo-700 hover:text-indigo-900 hover:underline"
          >
            Full change log
          </Link>
        </div>
        {!changes.data && !changes.error && <LoadingLine text="Loading recent changes…" />}
        {changes.data && changes.data.items.length === 0 && (
          <Card>
            <CardContent className="py-8 text-center text-sm text-slate-500">
              No changes yet. They appear here once a draft is generated.
            </CardContent>
          </Card>
        )}
        {changes.error && (
          <SectionError what="recent changes" message={changes.error} retry={changes.reload} />
        )}
        {changes.data && changes.data.items.length > 0 && (
          <ChangeLogTable items={changes.data.items} lookups={lookups} />
        )}
      </section>
    </div>
  );
}
