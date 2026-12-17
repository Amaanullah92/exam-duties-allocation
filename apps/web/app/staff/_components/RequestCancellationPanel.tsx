'use client';

// Side panel where a staff member asks to be let off one primary duty and says why. The duty stays
// theirs until the coordinator approves.
import { useState } from 'react';
import { Alert, Button, FieldError, Label, SidePanel } from '@/components/ui';
import { apiFetch, errorMessage, fieldErrors } from '@/lib/api';
import type { MyDuty } from '@/lib/my-duties';
import { dutyCourse } from '@/lib/my-duties';
import { formatDate, formatTimeRange } from '@/lib/time';

const MAX_REASON = 500;

type Props = {
  duty: MyDuty;
  onClose: () => void;
  onSent: () => void;
};

/** Reason form for POST /me/cancellations; shows the API's refusal (e.g. already pending) in place. */
export function RequestCancellationPanel({ duty, onClose, onSent }: Props) {
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (reason.trim() === '') {
      setReasonError('Please give a reason.');
      return;
    }
    setSending(true);
    setError(null);
    setReasonError(null);
    try {
      await apiFetch('/me/cancellations', {
        method: 'POST',
        body: { assignmentId: duty.assignmentId, reason: reason.trim() },
      });
      onSent();
    } catch (err) {
      const fields = fieldErrors(err);
      if (fields.reason) setReasonError(fields.reason);
      else setError(errorMessage(err));
      setSending(false);
    }
  }

  return (
    <SidePanel
      title="Request cancellation"
      description={`${duty.room} · ${formatDate(duty.date)}, ${formatTimeRange(duty.startMin, duty.endMin)}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button type="submit" form="cancellation-form" loading={sending}>
            Send request
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        {dutyCourse(duty)}. The coordinator decides. Until then this duty stays yours, so plan to
        attend unless the request is approved.
      </p>
      {error && <Alert tone="error">{error}</Alert>}
      <form id="cancellation-form" onSubmit={(e) => void send(e)} className="space-y-1.5">
        <Label htmlFor="cancellation-reason">Reason</Label>
        <textarea
          id="cancellation-reason"
          value={reason}
          maxLength={MAX_REASON}
          rows={5}
          autoFocus
          aria-invalid={reasonError ? true : undefined}
          aria-describedby={reasonError ? 'cancellation-reason-error' : undefined}
          onChange={(e) => setReason(e.target.value)}
          placeholder="For example: medical appointment at that time"
          className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
        />
        <p className="text-xs text-slate-500">
          {reason.length} / {MAX_REASON}
        </p>
        <FieldError id="cancellation-reason-error">{reasonError}</FieldError>
      </form>
    </SidePanel>
  );
}
