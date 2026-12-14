// The message under the draft header for the publish flow: the confirm box, the conflicts
// refusal, the error, or the success with a link to the new version.
import Link from 'next/link';
import { Alert, Button } from '@/components/ui';
import { pluralize } from '@/lib/plural';
import { publishPrompt } from '@/lib/publishing';
import type { PublishState } from './usePublish';

type PublishResultProps = {
  state: PublishState;
  versionNo: number | null;
  openSeats: number;
  openStandby: number;
  onConfirm: () => void;
  onDismiss: () => void;
};

/** Shows the step the publish flow is at; nothing when idle. */
export function PublishResult({
  state,
  versionNo,
  openSeats,
  openStandby,
  onConfirm,
  onDismiss,
}: PublishResultProps) {
  if (state.step === 'idle') return null;

  if (state.step === 'confirm' || state.step === 'publishing') {
    const { question, warning } = publishPrompt(versionNo ?? 0, openSeats, openStandby);
    return (
      <Alert tone={warning ? 'warning' : 'info'} title={question}>
        {warning && <p>Warning: {warning}</p>}
        <div className="mt-3 flex gap-2">
          <Button size="sm" onClick={onConfirm} loading={state.step === 'publishing'}>
            Yes, publish
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={onDismiss}
            disabled={state.step === 'publishing'}
          >
            Cancel
          </Button>
        </div>
      </Alert>
    );
  }

  if (state.step === 'done') {
    const { version, warning } = state.result;
    const open = (warning?.openSeats ?? 0) + (warning?.openStandby ?? 0);
    return (
      <Alert tone="success" title={`Version ${version.versionNo} is published.`}>
        <p>
          Staff can now see it.
          {open > 0 && ` ${pluralize(open, 'place was', 'places were')} left open.`}{' '}
          <Link href={`/coordinator/versions/${version.id}`} className="font-medium underline">
            Open version {version.versionNo}
          </Link>
        </p>
        <DismissButton onClick={onDismiss} />
      </Alert>
    );
  }

  if (state.step === 'conflicts') {
    return (
      <Alert
        tone="error"
        title={`Cannot publish: ${pluralize(state.count, 'row breaks', 'rows break')} a rule now.`}
      >
        <p>
          Nothing was published. Fix them in the{' '}
          <a href="#conflicts" className="font-medium underline">
            Conflicts panel
          </a>{' '}
          by replacing or removing each row, then publish again.
        </p>
        <DismissButton onClick={onDismiss} />
      </Alert>
    );
  }

  return (
    <Alert tone="error" title="Could not publish">
      <p>{state.message}</p>
      <DismissButton onClick={onDismiss} />
    </Alert>
  );
}

function DismissButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="mt-2 text-xs font-medium underline" onClick={onClick}>
      Dismiss
    </button>
  );
}
