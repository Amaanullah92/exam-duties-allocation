'use client';

// Notifications: the staff member's stored messages, unread first, with mark as read.
// Reloads by itself when a new version changes their duties.
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, cn, PageHeader, Spinner } from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';
import {
  localDateAndTime,
  type NotificationItem,
  type NotificationsResponse,
} from '@/lib/my-duties';
import { formatDate } from '@/lib/time';
import { useStaffLive } from '../_components/StaffLiveProvider';

/** The staff member's notifications page. */
export default function NotificationsPage() {
  const { revision, refreshUnread } = useStaffLive();
  const [data, setData] = useState<NotificationsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await apiFetch<NotificationsResponse>('/me/notifications'));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, revision]);

  /** Runs a mark-as-read call, then reloads the list and the sidebar count. */
  const markThen = async (path: string) => {
    setBusy(true);
    try {
      await apiFetch(path, { method: 'POST' });
      await load();
      refreshUnread();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const unread = data?.unreadCount ?? 0;

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Changes to your duties when a new roster version is published."
        actions={
          <Button
            variant="secondary"
            size="sm"
            disabled={unread === 0 || busy}
            onClick={() => markThen('/me/notifications/read-all')}
          >
            Mark all as read
          </Button>
        }
      />
      {error && (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      )}
      {!data && !error && (
        <div className="flex justify-center py-16 text-indigo-600" aria-label="Loading">
          <Spinner className="size-6" />
        </div>
      )}
      {data && data.items.length === 0 && (
        <Card className="px-5 py-10 text-center">
          <p className="font-medium text-slate-900">No notifications yet.</p>
          <p className="mt-1 text-sm text-slate-500">
            You are told here whenever a published roster changes your duties.
          </p>
        </Card>
      )}
      {data && data.items.length > 0 && (
        <Card>
          {/* The API already lists unread first, newest first within each group. */}
          <ul className="divide-y divide-slate-200">
            {data.items.map((item) => (
              <NotificationRow
                key={item.id}
                item={item}
                disabled={busy}
                onRead={() => markThen(`/me/notifications/${item.id}/read`)}
              />
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

type RowProps = { item: NotificationItem; disabled: boolean; onRead: () => void };

/** One notification; unread ones are tinted and have a "Mark as read" button. */
function NotificationRow({ item, disabled, onRead }: RowProps) {
  const isUnread = item.readAt === null;
  const { date, time } = localDateAndTime(item.createdAt);
  return (
    <li className={cn('flex items-start gap-4 px-5 py-4', isUnread && 'bg-indigo-50/60')}>
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm', isUnread ? 'font-medium text-slate-900' : 'text-slate-600')}>
          {isUnread && (
            <Badge tone="primary" className="mr-2">
              New
            </Badge>
          )}
          {item.message}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {formatDate(date)} at {time}
        </p>
      </div>
      {isUnread && (
        <Button variant="ghost" size="sm" disabled={disabled} onClick={onRead}>
          Mark as read
        </Button>
      )}
    </li>
  );
}
