'use client';

// My requests: the staff member's own cancellation requests with their status and the decision.
// Reloads when a live event arrives, so an approval or rejection shows up without a refresh.
import { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Card,
  CardContent,
  PageHeader,
  Spinner,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';
import {
  decisionText,
  dutyPlaceText,
  dutyWhenText,
  statusLabel,
  statusTone,
  timestampText,
  type MyCancellation,
} from '@/lib/cancellations';
import { useStaffLive } from '../_components/StaffLiveProvider';

/** The caller's cancellation requests, newest first. */
export default function MyRequestsPage() {
  const { revision } = useStaffLive();
  const [requests, setRequests] = useState<MyCancellation[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<MyCancellation[]>('/me/cancellations')
      .then((result) => {
        if (!active) return;
        setRequests(result);
        setError(null);
      })
      .catch((err) => active && setError(errorMessage(err)));
    // Ignore an answer that arrives after the page was left or a newer load started.
    return () => {
      active = false;
    };
  }, [revision]);

  return (
    <>
      <PageHeader
        title="My requests"
        description="Cancellation requests you sent. A duty stays yours until a request is approved."
      />
      {error && <Alert tone="error">{error}</Alert>}
      {!requests && !error && (
        <div className="flex justify-center py-16 text-indigo-600" aria-label="Loading">
          <Spinner className="size-6" />
        </div>
      )}
      {requests && requests.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center">
            <p className="font-medium text-slate-900">You have not sent any requests.</p>
            <p className="mt-1 text-sm text-slate-500">
              Use &ldquo;Request cancellation&rdquo; on My duties if you cannot attend a duty.
            </p>
          </CardContent>
        </Card>
      )}
      {requests && requests.length > 0 && (
        <Table>
          <THead>
            <TR>
              <TH>Sent</TH>
              <TH>Duty</TH>
              <TH>Reason</TH>
              <TH>Status</TH>
              <TH>Decision</TH>
            </TR>
          </THead>
          <TBody>
            {requests.map((r) => (
              <TR key={r.id} className="align-top">
                <TD className="whitespace-nowrap">{timestampText(r.createdAt)}</TD>
                <TD>
                  <span className="font-medium text-slate-900">{dutyPlaceText(r.duty)}</span>
                  <span className="block text-xs text-slate-500">{dutyWhenText(r.duty)}</span>
                </TD>
                <TD className="max-w-xs">{r.reason}</TD>
                <TD>
                  <Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge>
                </TD>
                <TD className="max-w-xs text-slate-600">{decisionText(r)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </>
  );
}
