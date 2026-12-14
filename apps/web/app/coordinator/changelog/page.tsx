'use client';

// Change log page: what happened, who did it and when, newest first. Filters and the page number
// live in the URL, so reloading or sharing the link shows the same rows.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, CardContent, PageHeader, Spinner } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import type { SessionResponse, StaffRef } from '@/lib/draft-roster';
import {
  buildLookups,
  filterErrorMessage,
  filtersFromParams,
  filtersToQuery,
  pageRangeText,
  type ChangeLogFilters as Filters,
  type ChangeLogPage,
  type ChangeLookups,
  type VersionRow,
} from '@/lib/publishing';
import { ChangeLogFilters } from './_components/ChangeLogFilters';
import { ChangeLogTable } from './_components/ChangeLogTable';

/** Staff, versions and sessions, so the descriptions can show names instead of ids. */
type Reference = { versions: VersionRow[]; lookups: ChangeLookups };

/** Loads the names; if that fails the log still shows, with ids in the descriptions. */
async function loadReference(): Promise<Reference> {
  try {
    const [staff, versions, sessions] = await Promise.all([
      apiFetch<StaffRef[]>('/staff'),
      apiFetch<VersionRow[]>('/rosters'),
      apiFetch<SessionResponse[]>('/sessions'),
    ]);
    return { versions, lookups: buildLookups(staff, versions, sessions) };
  } catch {
    return { versions: [], lookups: buildLookups([], [], []) };
  }
}

/** The coordinator's change log. useSearchParams needs a Suspense boundary in the App Router. */
export default function ChangeLogPageRoute() {
  return (
    <Suspense fallback={<LoadingLine text="Loading the change log…" />}>
      <ChangeLog />
    </Suspense>
  );
}

function ChangeLog() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const query = params.toString();
  const filters = useMemo(() => filtersFromParams(new URLSearchParams(query)), [query]);

  const [reference, setReference] = useState<Reference | null>(null);
  const [result, setResult] = useState<{ query: string; page: ChangeLogPage } | null>(null);
  const [error, setError] = useState<{ query: string; message: string } | null>(null);

  useEffect(() => {
    void loadReference().then(setReference);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const apiQuery = filtersToQuery(filters);
    apiFetch<ChangeLogPage>(`/changelog${apiQuery ? `?${apiQuery}` : ''}`)
      .then((page) => !cancelled && setResult({ query, page }))
      .catch((err) => !cancelled && setError({ query, message: filterErrorMessage(err) }));
    return () => {
      cancelled = true;
    };
  }, [filters, query]);

  const go = (next: Filters) => {
    const q = filtersToQuery(next);
    router.push(q ? `${pathname}?${q}` : pathname);
  };

  // Only results for the current URL count; older ones are still on screen while loading.
  const currentError = error?.query === query ? error.message : null;
  const page = result?.page ?? null;
  const loading = result?.query !== query && !currentError;
  const lastPage = page ? Math.max(1, Math.ceil(page.total / page.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Change log"
        description="Every change to a roster: who made it and when, newest first."
      />

      <ChangeLogFilters
        // A new key when the URL changes resets the form to the URL's filters.
        key={query}
        value={filters}
        versions={reference?.versions ?? []}
        onApply={go}
        onClear={() => router.push(pathname)}
      />

      {currentError && (
        <Alert tone="error" title="Could not load the change log">
          {currentError}
        </Alert>
      )}

      {loading && <LoadingLine text="Loading entries…" />}

      {page && !currentError && (
        <>
          {page.items.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-slate-600">
                No changes match these filters.
              </CardContent>
            </Card>
          ) : (
            <ChangeLogTable
              items={page.items}
              lookups={reference?.lookups ?? buildLookups([], [], [])}
            />
          )}

          <nav className="flex items-center justify-between" aria-label="Change log pages">
            <p className="text-sm text-slate-600" aria-live="polite">
              {pageRangeText(page.page, page.pageSize, page.items.length, page.total)}
            </p>
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-500">
                Page {page.page} of {lastPage}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page.page <= 1 || loading}
                onClick={() => go({ ...filters, page: page.page - 1 })}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page.page >= lastPage || loading}
                onClick={() => go({ ...filters, page: page.page + 1 })}
              >
                Next
              </Button>
            </div>
          </nav>
        </>
      )}
    </div>
  );
}

function LoadingLine({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-slate-500">
      <Spinner className="size-4" /> {text}
    </p>
  );
}
