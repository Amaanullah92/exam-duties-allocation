'use client';

// One roster version, read only: a banner, headline counts, the three roster views (by staff,
// by date, by room) with export and print buttons, and its vacancies. There are no edit buttons;
// changes go through Revise.
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, PageHeader, Spinner, cn } from '@/components/ui';
import { ApiError, apiFetch, errorMessage } from '@/lib/api';
import type { VacanciesResponse } from '@/lib/draft-roster';
import {
  formatTimestamp,
  type RosterViewBy,
  type RosterViewResponse,
  type VersionRow,
} from '@/lib/publishing';
import { DateView } from '../_components/DateView';
import { ExportButtons } from '../_components/ExportButtons';
import { RoomView } from '../_components/RoomView';
import { StaffView } from '../_components/StaffView';
import { StatusBadge } from '../_components/StatusBadge';
import { VersionBanner } from '../_components/VersionBanner';
import { VersionVacancies } from '../_components/VersionVacancies';
import { ViewTabs } from '../_components/ViewTabs';

/** The version row (publisher, counts) and its vacancies, loaded once. */
type Loaded = { row: VersionRow; basedOnNo: number | null; vacancies: VacanciesResponse };

async function loadVersion(id: number): Promise<Loaded> {
  const [versions, vacancies] = await Promise.all([
    apiFetch<VersionRow[]>('/rosters'),
    apiFetch<VacanciesResponse>(`/rosters/${id}/vacancies`),
  ]);
  const row = versions.find((v) => v.id === id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Roster version not found.');
  const basedOn = versions.find((v) => v.id === row.basedOnId);
  return { row, basedOnNo: basedOn?.versionNo ?? null, vacancies };
}

/** The coordinator's read-only page for one version. */
export default function VersionPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [by, setBy] = useState<RosterViewBy>('staff');
  // Views already fetched, so switching back to a tab is instant.
  const [views, setViews] = useState<Partial<Record<RosterViewBy, RosterViewResponse>>>({});
  const [viewError, setViewError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoaded(await loadVersion(id));
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (views[by]) return;
    let cancelled = false;
    apiFetch<RosterViewResponse>(`/rosters/${id}/view?by=${by}`)
      .then((view) => {
        if (cancelled) return;
        setViews((old) => ({ ...old, [by]: view }));
        setViewError(null);
      })
      .catch((err) => !cancelled && setViewError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [id, by, views]);

  const view = views[by];
  const row = loaded?.row;

  return (
    <div className="space-y-6">
      <PageHeader
        title={row ? `Version ${row.versionNo}` : 'Roster version'}
        description={row ? <VersionFacts loaded={loaded} /> : undefined}
        actions={
          <Link
            href="/coordinator/versions"
            className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
          >
            ← All versions
          </Link>
        }
      />

      {loadError && (
        <Alert tone="error" title="Could not load this version">
          <p>{loadError}</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => void load()}>
            Try again
          </Button>
        </Alert>
      )}

      {!loaded && !loadError && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner className="size-4" /> Loading the version…
        </p>
      )}

      {loaded && (
        <>
          <VersionBanner status={loaded.row.status} />
          <CountCards loaded={loaded} view={views.staff ?? view} />

          <section className="space-y-4">
            <ExportButtons versionId={id} by={by} />
            <ViewTabs active={by} onChange={setBy} />
            <div id="roster-view-panel" role="tabpanel" aria-label="Roster view">
              {viewError && <Alert tone="error">{viewError}</Alert>}
              {!view && !viewError && (
                <p className="flex items-center gap-2 text-sm text-slate-500">
                  <Spinner className="size-4" /> Loading the view…
                </p>
              )}
              {view && <RosterViewPanel view={view} />}
            </div>
          </section>

          <VersionVacancies vacancies={loaded.vacancies} />
        </>
      )}
    </div>
  );
}

/** Status, publish date and publisher, and which version it was revised from. */
function VersionFacts({ loaded }: { loaded: Loaded | null }) {
  if (!loaded) return null;
  const { row, basedOnNo } = loaded;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <StatusBadge status={row.status} />
      {row.publishedAt
        ? `Published ${formatTimestamp(row.publishedAt)}${row.publishedBy ? ` by ${row.publishedBy.name}` : ''}`
        : `Created ${formatTimestamp(row.createdAt)}`}
      {basedOnNo !== null && <span>· revised from version {basedOnNo}</span>}
    </span>
  );
}

/** Headline numbers; snapshot counts for published versions, live numbers for the draft. */
function CountCards({ loaded, view }: { loaded: Loaded; view?: RosterViewResponse }) {
  const openSeats = loaded.vacancies.seats.reduce((n, s) => n + s.openSeatNos.length, 0);
  const openStandby = loaded.vacancies.standby.reduce((n, s) => n + s.openPositionNos.length, 0);
  const counts = view?.counts;
  const cards = [
    { label: 'Assignments', value: counts?.assignments ?? loaded.row.assignmentCount },
    { label: 'Room seats', value: counts?.primary },
    { label: 'Standby', value: counts?.standby },
    { label: 'Open seats', value: counts?.openSeats ?? openSeats, alert: true },
    { label: 'Open standby', value: counts?.openStandby ?? openStandby, alert: true },
  ].filter((c) => c.value !== undefined);

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      {cards.map((card) => (
        <Card key={card.label} className="px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{card.label}</p>
          <p
            className={cn(
              'mt-1 text-2xl font-semibold tabular-nums',
              card.alert && (card.value ?? 0) > 0 ? 'text-amber-700' : 'text-slate-900',
            )}
          >
            {card.value}
          </p>
        </Card>
      ))}
    </div>
  );
}

/** Picks the right view component for the response. */
function RosterViewPanel({ view }: { view: RosterViewResponse }) {
  if (view.groups.length === 0) {
    return <p className="text-sm text-slate-500">This version has no assignments.</p>;
  }
  if (view.by === 'staff') return <StaffView groups={view.groups} />;
  if (view.by === 'date') return <DateView groups={view.groups} />;
  return <RoomView groups={view.groups} standby={view.standby} />;
}
