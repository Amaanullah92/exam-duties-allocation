'use client';

// Page-level messages shared by the master data screens: notice banner, load error, loading line.
import { useEffect, useRef } from 'react';
import { Alert, Button, Spinner } from '@/components/ui';

/** A success or error message about the last action. */
export type Notice = { tone: 'success' | 'error'; text: string };

/** The last action's result, with a Dismiss link. A 409 from a delete shows here in the API's words. */
export function NoticeBanner({ notice, onDismiss }: { notice: Notice; onDismiss: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  // The action may have been far down the page (e.g. the last session), so bring the result into view.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [notice]);

  return (
    <div ref={ref} className="scroll-mt-20">
      <Alert tone={notice.tone}>
        <div className="flex items-start justify-between gap-4">
          <span>{notice.text}</span>
          <button type="button" className="text-xs font-medium underline" onClick={onDismiss}>
            Dismiss
          </button>
        </div>
      </Alert>
    </div>
  );
}

/** Shown when the first load fails, with a retry button. */
export function LoadError({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <Alert tone="error" title={title}>
      <p>{message}</p>
      <Button size="sm" variant="secondary" className="mt-2" onClick={onRetry}>
        Try again
      </Button>
    </Alert>
  );
}

/** A spinner with a short text, e.g. "Loading staff…". */
export function LoadingLine({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-slate-500" aria-live="polite">
      <Spinner className="size-4" /> {text}
    </p>
  );
}
