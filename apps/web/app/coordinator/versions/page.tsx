'use client';

// Versions page: every roster version with its status and counts, and Revise, which starts a new
// draft from the latest published version and opens it on the draft page.
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, CardContent, PageHeader, Spinner } from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';
import { reviseState, type VersionRow } from '@/lib/publishing';
import { VersionsTable } from './_components/VersionsTable';

/** The coordinator's versions list. */
export default function VersionsPage() {
  const router = useRouter();
  const [versions, setVersions] = useState<VersionRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revising, setRevising] = useState(false);
  const [reviseError, setReviseError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setVersions(await apiFetch<VersionRow[]>('/rosters'));
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function revise() {
    setRevising(true);
    setReviseError(null);
    try {
      await apiFetch('/rosters/revise', { method: 'POST' });
      router.push('/coordinator/draft');
    } catch (err) {
      setReviseError(errorMessage(err));
      setRevising(false);
      // DRAFT_EXISTS or NOTHING_PUBLISHED means this list is out of date.
      await load();
    }
  }

  const revisable = versions ? reviseState(versions) : { ok: false, reason: null };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Versions"
        description="Every roster version, newest first. Published versions never change; revise to make a new draft."
        actions={
          <Button
            onClick={() => void revise()}
            loading={revising}
            disabled={!revisable.ok}
            title={revisable.reason ?? 'Copy the latest published version into a new draft'}
          >
            Revise
          </Button>
        }
      />

      {versions && !revisable.ok && revisable.reason && (
        <p className="text-sm text-slate-500">Revise is not available: {revisable.reason}</p>
      )}

      {reviseError && (
        <Alert tone="error" title="Could not revise">
          {reviseError}
        </Alert>
      )}

      {loadError && (
        <Alert tone="error" title="Could not load the versions">
          <p>{loadError}</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => void load()}>
            Try again
          </Button>
        </Alert>
      )}

      {!versions && !loadError && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner className="size-4" /> Loading versions…
        </p>
      )}

      {versions && versions.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-base font-medium text-slate-900">No roster versions yet.</p>
            <p className="mt-1 text-sm text-slate-500">
              Generate a draft on the Draft roster page, then publish it.
            </p>
          </CardContent>
        </Card>
      )}

      {versions && versions.length > 0 && <VersionsTable versions={versions} />}
    </div>
  );
}
