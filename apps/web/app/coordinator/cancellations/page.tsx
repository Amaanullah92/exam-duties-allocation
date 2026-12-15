'use client';

// Cancellations: staff requests to be let off a published duty. Pending requests open a review
// panel (approve with a replacement or vacant, or reject); History lists decided ones with the
// replacement or the reject note.
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  cn,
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
  type CancellationItem,
} from '@/lib/cancellations';
import { ReviewPanel } from './_components/ReviewPanel';

type Tab = 'pending' | 'history';

/** The coordinator's cancellation requests screen. */
export default function CancellationsPage() {
  const [items, setItems] = useState<CancellationItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('pending');
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await apiFetch<CancellationItem[]>('/cancellations'));
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const closePanel = useCallback(() => setReviewing(null), []);
  const onDecided = useCallback(
    (message: string) => {
      setReviewing(null);
      setDone(message);
      void load();
    },
    [load],
  );

  const pending = items?.filter((i) => i.status === 'PENDING') ?? [];
  // Oldest first, so the request waiting longest is at the top.
  const pendingOldestFirst = [...pending].reverse();
  const history = items?.filter((i) => i.status !== 'PENDING') ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cancellations"
        description="Staff requests to be let off a published duty. Approving publishes a new roster version straight away."
      />

      {done && <Alert tone="success">{done}</Alert>}
      {loadError && (
        <Alert tone="error" title="Could not load the requests">
          <p>{loadError}</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => void load()}>
            Try again
          </Button>
        </Alert>
      )}

      <div role="tablist" aria-label="Requests" className="flex gap-1 border-b border-slate-200">
        <TabButton active={tab === 'pending'} onClick={() => setTab('pending')}>
          Pending{' '}
          {items && (
            <Badge tone={pending.length > 0 ? 'warning' : 'neutral'}>{pending.length}</Badge>
          )}
        </TabButton>
        <TabButton active={tab === 'history'} onClick={() => setTab('history')}>
          History {items && <Badge>{history.length}</Badge>}
        </TabButton>
      </div>

      {!items && !loadError && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner className="size-4" /> Loading requests…
        </p>
      )}

      {items && tab === 'pending' && (
        <PendingTable
          items={pendingOldestFirst}
          onReview={(id) => {
            setDone(null);
            setReviewing(id);
          }}
        />
      )}
      {items && tab === 'history' && <HistoryTable items={history} />}

      {reviewing !== null && (
        <ReviewPanel
          key={reviewing}
          requestId={reviewing}
          onClose={closePanel}
          onDecided={onDecided}
        />
      )}
    </div>
  );
}

/** One tab of the tab bar. */
function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        '-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium',
        active
          ? 'border-indigo-600 text-indigo-700'
          : 'border-transparent text-slate-500 hover:text-slate-800',
      )}
    >
      {children}
    </button>
  );
}

/** A message in a card when a tab has no rows. */
function EmptyCard({ title, text }: { title: string; text: string }) {
  return (
    <Card>
      <CardContent className="py-10 text-center">
        <p className="font-medium text-slate-900">{title}</p>
        <p className="mt-1 text-sm text-slate-500">{text}</p>
      </CardContent>
    </Card>
  );
}

/** The duty's place in bold with its date and time underneath. */
function DutyCell({ item }: { item: CancellationItem }) {
  return (
    <TD>
      <span className="font-medium text-slate-900">{dutyPlaceText(item.duty)}</span>
      <span className="block text-xs text-slate-500">{dutyWhenText(item.duty)}</span>
    </TD>
  );
}

/** Pending requests with a Review button each. */
function PendingTable({
  items,
  onReview,
}: {
  items: CancellationItem[];
  onReview: (id: number) => void;
}) {
  if (items.length === 0) {
    return (
      <EmptyCard
        title="No pending requests."
        text="When a staff member asks to cancel a duty, it appears here."
      />
    );
  }
  return (
    <Table>
      <THead>
        <TR>
          <TH>Sent</TH>
          <TH>Staff</TH>
          <TH>Duty</TH>
          <TH>Reason</TH>
          <TH className="text-right">Action</TH>
        </TR>
      </THead>
      <TBody>
        {items.map((item) => (
          <TR key={item.id} className="align-top">
            <TD className="whitespace-nowrap">{timestampText(item.createdAt)}</TD>
            <TD>
              {item.staff.name}
              <span className="block text-xs text-slate-500">{item.staff.code}</span>
            </TD>
            <DutyCell item={item} />
            <TD className="max-w-xs">{item.reason}</TD>
            <TD className="text-right">
              <Button size="sm" onClick={() => onReview(item.id)}>
                Review
              </Button>
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

/** Decided requests, newest first, with the outcome and who decided when. */
function HistoryTable({ items }: { items: CancellationItem[] }) {
  if (items.length === 0) {
    return (
      <EmptyCard
        title="No decided requests yet."
        text="Approved and rejected requests appear here."
      />
    );
  }
  return (
    <Table>
      <THead>
        <TR>
          <TH>Sent</TH>
          <TH>Staff</TH>
          <TH>Duty</TH>
          <TH>Reason</TH>
          <TH>Status</TH>
          <TH>Outcome</TH>
          <TH>Decided</TH>
        </TR>
      </THead>
      <TBody>
        {items.map((item) => (
          <TR key={item.id} className="align-top">
            <TD className="whitespace-nowrap">{timestampText(item.createdAt)}</TD>
            <TD>
              {item.staff.name}
              <span className="block text-xs text-slate-500">{item.staff.code}</span>
            </TD>
            <DutyCell item={item} />
            <TD className="max-w-xs">{item.reason}</TD>
            <TD>
              <Badge tone={statusTone(item.status)}>{statusLabel(item.status)}</Badge>
            </TD>
            <TD className="max-w-xs text-slate-600">{decisionText(item)}</TD>
            <TD className="whitespace-nowrap text-xs text-slate-500">
              {item.decidedAt ? timestampText(item.decidedAt) : '—'}
              {item.decidedBy && <span className="block">{item.decidedBy}</span>}
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
