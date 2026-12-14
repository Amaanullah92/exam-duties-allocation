'use client';

// Print page for one roster version and view (FR-11). It shows the same view components as the
// version page, with print styles: no sidebar or buttons, plain tables, a new page per group.
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Alert, Button, Spinner } from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';
import { rosterTitle, viewFromParam } from '@/lib/exports';
import { VIEW_LABELS, type RosterViewResponse } from '@/lib/publishing';
import { DateView } from '../../_components/DateView';
import { RoomView } from '../../_components/RoomView';
import { StaffView } from '../../_components/StaffView';
import './print.css';

/** The print page; useSearchParams needs a Suspense boundary in the App Router. */
export default function PrintPage() {
  return (
    <Suspense fallback={<Loading />}>
      <PrintRoster />
    </Suspense>
  );
}

function PrintRoster() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const by = viewFromParam(useSearchParams().get('by'));

  const [view, setView] = useState<RosterViewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<RosterViewResponse>(`/rosters/${id}/view?by=${by}`)
      .then((loaded) => !cancelled && setView(loaded))
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [id, by]);

  const heading = view ? rosterTitle(view.version, by) : null;

  return (
    <div className="print-page mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/coordinator/versions/${id}`}
          className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
        >
          ← Back to the version
        </Link>
        {/* Printing starts only when the coordinator asks, never on page load. */}
        <Button size="sm" onClick={() => window.print()} disabled={!view}>
          Print
        </Button>
      </div>

      {error && (
        <Alert tone="error" title="Could not load the roster">
          <p>{error}</p>
        </Alert>
      )}
      {!view && !error && <Loading />}

      {view && heading && (
        <>
          <header className="border-b border-slate-300 pb-3">
            <h1 className="text-2xl font-semibold text-slate-900">{heading.title}</h1>
            <p className="mt-1 text-sm text-slate-600">
              {heading.subtitle} · {VIEW_LABELS[by]}
            </p>
          </header>
          <PrintView view={view} />
        </>
      )}
    </div>
  );
}

/** The roster in the asked view, using the same components as the version page. */
function PrintView({ view }: { view: RosterViewResponse }) {
  if (view.groups.length === 0 && !(view.by === 'room' && view.standby.length > 0)) {
    return <p className="text-sm text-slate-500">This version has no assignments.</p>;
  }
  if (view.by === 'staff') return <StaffView groups={view.groups} />;
  if (view.by === 'date') return <DateView groups={view.groups} />;
  return <RoomView groups={view.groups} standby={view.standby} />;
}

function Loading() {
  return (
    <p className="flex items-center gap-2 text-sm text-slate-500 print:hidden">
      <Spinner className="size-4" /> Loading the roster…
    </p>
  );
}
