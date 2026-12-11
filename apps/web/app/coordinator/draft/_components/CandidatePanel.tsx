'use client';

// Side panel for filling or replacing one slot: eligible staff with one-click assign, and
// ineligible staff with the engine's reasons. A server refusal (409 RULE_VIOLATION) is shown here.
import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Spinner } from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';
import {
  candidatesPath,
  type CandidatesResponse,
  type PanelTarget,
  type StaffRef,
} from '@/lib/draft-roster';
import type { Reason } from '@/lib/reasons';
import { pluralize } from '@/lib/plural';
import { formatHours } from '@/lib/time';
import { ReasonList } from './ReasonList';

/** The reasons the server gave when it refused to save a choice. */
export type Violation = { staff: StaffRef; reasons: Reason[] };

type CandidatePanelProps = {
  target: PanelTarget;
  assigningId: number | null;
  violation: Violation | null;
  error: string | null;
  onAssign: (staff: StaffRef) => void;
  onClose: () => void;
};

/**
 * Loads GET /candidates for the target and lists who can take it. Give it a `key` per target
 * so a new slot starts with a fresh list.
 */
export function CandidatePanel({
  target,
  assigningId,
  violation,
  error,
  onAssign,
  onClose,
}: CandidatePanelProps) {
  const [data, setData] = useState<CandidatesResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const busy = assigningId !== null;

  useEffect(() => {
    // Ignore a late answer if the panel was closed or retargeted meanwhile.
    let cancelled = false;
    apiFetch<CandidatesResponse>(candidatesPath(target))
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setLoadError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [target]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 z-30 bg-slate-900/20" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="candidate-panel-title"
        className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[440px] flex-col border-l border-slate-200 bg-white shadow-xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 id="candidate-panel-title" className="text-base font-semibold text-slate-900">
              {target.replacing ? `Replace ${target.replacing.staff.name}` : 'Fill this place'}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">{target.slot.title}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close panel">
            Close
          </Button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {violation && (
            <Alert
              tone="error"
              title={`${violation.staff.code} cannot take this duty. Nothing was saved.`}
            >
              <ReasonList reasons={violation.reasons} />
            </Alert>
          )}
          {error && <Alert tone="error">{error}</Alert>}
          {loadError && <Alert tone="error">{loadError}</Alert>}
          {!data && !loadError && (
            <p className="flex items-center gap-2 text-sm text-slate-500">
              <Spinner className="size-4" /> Loading candidates…
            </p>
          )}

          {data && (
            <>
              <section>
                <h3 className="mb-2 text-sm font-semibold text-slate-900">
                  Eligible ({data.eligible.length})
                </h3>
                {data.eligible.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Nobody can take this place without breaking a rule.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
                    {data.eligible.map((c) => (
                      <li
                        key={c.staff.id}
                        className="flex items-center justify-between gap-3 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900">
                            {c.staff.name} {c.isStandby && <Badge tone="info">Standby</Badge>}
                          </p>
                          <p className="text-xs text-slate-500">
                            {c.staff.code} · {pluralize(c.duties, 'duty', 'duties')} ·{' '}
                            {formatHours(c.hours)}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => onAssign(c.staff)}
                          loading={assigningId === c.staff.id}
                          disabled={busy}
                        >
                          Assign
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {data.ineligible.length > 0 && (
                <details className="rounded-md border border-slate-200">
                  <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-slate-700">
                    Not eligible ({data.ineligible.length})
                  </summary>
                  <ul className="divide-y divide-slate-100 border-t border-slate-200">
                    {data.ineligible.map(({ staff, reasons }) => (
                      <li key={staff.id} className="px-3 py-2">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-medium text-slate-900">
                            {staff.name}{' '}
                            <span className="text-xs text-slate-500">{staff.code}</span>
                          </p>
                          {/* Sends the request anyway so the server's own check (and its refusal) is visible. */}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2"
                            onClick={() => onAssign(staff)}
                            loading={assigningId === staff.id}
                            disabled={busy}
                          >
                            Try anyway
                          </Button>
                        </div>
                        <ReasonList reasons={reasons} className="mt-1 text-slate-600" />
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  );
}
