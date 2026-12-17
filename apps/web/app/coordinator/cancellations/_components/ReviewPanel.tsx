'use client';

// Side panel where the coordinator decides one pending cancellation request: pick a replacement
// from the engine's suggestions (standby of that session first) or leave the seat vacant, or
// reject with a note. A refusal by the server (V8) is shown here with its reasons.
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Label, SidePanel, Spinner } from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';
import {
  approvedText,
  dutyPlaceText,
  dutyWhenText,
  loadText,
  replacementRefusal,
  timestampText,
  type ApproveResponse,
  type CancellationDetail,
  type Suggestion,
} from '@/lib/cancellations';
import { reasonLabel, type Reason } from '@/lib/reasons';

/** The staff member the server refused, with why and who could take the seat instead. */
type Refusal = { code: string; reasons: Reason[]; suggestions: Suggestion[] };

type Props = {
  requestId: number;
  onClose: () => void;
  /** Called with a success line after an approval or rejection. */
  onDecided: (message: string) => void;
};

const VACANT = 'vacant';

/** Loads GET /cancellations/:id and sends approve or reject. Give it a `key` per request. */
export function ReviewPanel({ requestId, onClose, onDecided }: Props) {
  const [detail, setDetail] = useState<CancellationDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [choice, setChoice] = useState<number | typeof VACANT | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await apiFetch<CancellationDetail>(`/cancellations/${requestId}`);
      setDetail(result);
      setLoadError(null);
      // Start on the engine's first suggestion: the standby of that session when there is one.
      const first = result.options?.suggestions[0];
      setChoice((current) => current ?? (first ? first.staff.id : VACANT));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [requestId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function approve(staffId: number | null, staffCode: string | null) {
    setBusy('approve');
    setError(null);
    setRefusal(null);
    try {
      const result = await apiFetch<ApproveResponse>(`/cancellations/${requestId}/approve`, {
        method: 'POST',
        body: { replacementStaffId: staffId },
      });
      onDecided(approvedText(result));
    } catch (err) {
      const refused = replacementRefusal(err);
      if (refused) setRefusal({ code: staffCode ?? 'This person', ...refused });
      else setError(errorMessage(err));
      setBusy(null);
      // The roster may have moved on; show fresh suggestions.
      await load();
    }
  }

  async function reject() {
    setBusy('reject');
    setError(null);
    try {
      await apiFetch(`/cancellations/${requestId}/reject`, {
        method: 'POST',
        body: note.trim() ? { note: note.trim() } : {},
      });
      onDecided(
        `Rejected. ${detail?.request.staff.name ?? 'The staff member'} keeps the duty and was told.`,
      );
    } catch (err) {
      setError(errorMessage(err));
      setBusy(null);
    }
  }

  const request = detail?.request;
  const options = detail?.options;
  const suggestions = options?.suggestions ?? [];
  const chosen = suggestions.find((s) => s.staff.id === choice);
  const canApprove = options?.inCurrentRoster === true && choice !== null;

  return (
    <SidePanel
      title="Review cancellation"
      description={request ? `${request.staff.name} (${request.staff.code})` : undefined}
      onClose={onClose}
      footer={
        request?.status === 'PENDING' && (
          <>
            <Button
              variant="secondary"
              onClick={() => void reject()}
              loading={busy === 'reject'}
              disabled={busy !== null}
            >
              Reject
            </Button>
            <Button
              onClick={() =>
                void approve(
                  choice === VACANT ? null : (choice ?? null),
                  chosen?.staff.code ?? null,
                )
              }
              loading={busy === 'approve'}
              disabled={busy !== null || !canApprove}
            >
              {choice === VACANT ? 'Approve, leave vacant' : 'Approve'}
            </Button>
          </>
        )
      }
    >
      {loadError && <Alert tone="error">{loadError}</Alert>}
      {!detail && !loadError && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner className="size-4" /> Loading request…
        </p>
      )}

      {request && (
        <dl className="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1.5 text-sm">
          <dt className="text-slate-500">Duty</dt>
          <dd className="font-medium text-slate-900">{dutyPlaceText(request.duty)}</dd>
          <dt className="text-slate-500">When</dt>
          <dd>{dutyWhenText(request.duty)}</dd>
          <dt className="text-slate-500">Reason</dt>
          <dd>{request.reason}</dd>
          <dt className="text-slate-500">Sent</dt>
          <dd>{timestampText(request.createdAt)}</dd>
        </dl>
      )}

      {refusal && (
        <Alert tone="error" title={`${refusal.code} cannot take this duty. Nothing was saved.`}>
          <ReasonLines reasons={refusal.reasons} />
          {refusal.suggestions.length > 0 && (
            <p className="mt-2">
              Can take it instead:{' '}
              {refusal.suggestions.map((s) => `${s.staff.name} (${s.staff.code})`).join(', ')}.
            </p>
          )}
        </Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}

      {options && !options.inCurrentRoster && (
        <Alert tone="warning" title="This duty is no longer in the current roster">
          A later version already changed it, so there is nothing to cancel. Reject the request.
        </Alert>
      )}

      {options?.inCurrentRoster && (
        <fieldset className="space-y-2" disabled={busy !== null}>
          <legend className="mb-2 text-sm font-semibold text-slate-900">
            Replacement ({suggestions.length} eligible)
          </legend>
          <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
            {suggestions.map((s) => (
              <li key={s.staff.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="replacement"
                    checked={choice === s.staff.id}
                    onChange={() => setChoice(s.staff.id)}
                    className="size-4 accent-indigo-600"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-slate-900">
                      {s.staff.name}{' '}
                      {s.isStandby && <Badge tone="info">Standby in this session</Badge>}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {s.staff.code} · {loadText(s)}
                    </span>
                  </span>
                </label>
              </li>
            ))}
            <li>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50">
                <input
                  type="radio"
                  name="replacement"
                  checked={choice === VACANT}
                  onChange={() => setChoice(VACANT)}
                  className="size-4 accent-indigo-600"
                />
                <span className="text-sm text-slate-700">
                  Leave the seat vacant (it shows as a vacancy)
                </span>
              </label>
            </li>
          </ul>

          {options.ineligible.length > 0 && (
            <details className="rounded-md border border-slate-200">
              <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-slate-700">
                Not eligible ({options.ineligible.length})
              </summary>
              <ul className="divide-y divide-slate-100 border-t border-slate-200">
                {options.ineligible.map(({ staff, reasons }) => (
                  <li key={staff.id} className="px-3 py-2">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-slate-900">
                        {staff.name} <span className="text-xs text-slate-500">{staff.code}</span>
                      </p>
                      {/* Sends the approval anyway so the server's own check (and its refusal) is visible. */}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        onClick={() => void approve(staff.id, staff.code)}
                        disabled={busy !== null}
                      >
                        Try anyway
                      </Button>
                    </div>
                    <ReasonLines reasons={reasons} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </fieldset>
      )}

      {request?.status === 'PENDING' && (
        <div className="space-y-1.5">
          <Label htmlFor="reject-note">Note if you reject (optional)</Label>
          <textarea
            id="reject-note"
            value={note}
            maxLength={500}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            placeholder="For example: no cover is available that day"
            className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          />
        </div>
      )}
    </SidePanel>
  );
}

/** The engine's reasons, one per line, label first. */
function ReasonLines({ reasons }: { reasons: Reason[] }) {
  return (
    <ul className="mt-1 space-y-0.5 text-sm text-slate-600">
      {reasons.map((reason, i) => (
        <li key={`${reason.code}-${i}`}>
          <span className="font-medium">{reasonLabel(reason.code)}:</span> {reason.message}
        </li>
      ))}
    </ul>
  );
}
