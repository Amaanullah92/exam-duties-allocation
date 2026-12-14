// Page title for the draft roster: version number, status, the two Generate actions and Publish.
import { Badge, Button, ConfirmButton, PageHeader } from '@/components/ui';
import type { DraftResponse, RosterSummary } from '@/lib/draft-roster';
import { PublishResult } from '../../versions/_components/PublishResult';
import { usePublish } from '../../versions/_components/usePublish';

type DraftHeaderProps = {
  version: DraftResponse['version'] | null;
  generating: 'fill' | 'reset' | null;
  onGenerate: (mode: 'fill' | 'reset') => void;
  summary: RosterSummary | null;
  onPublished: () => void | Promise<void>;
};

/**
 * Title with version and status, "Generate (fill)", a confirmed "Reset and generate" and Publish.
 * The publish flow (publishing module) shows its confirm box and outcome under the title.
 */
export function DraftHeader({
  version,
  generating,
  onGenerate,
  summary,
  onPublished,
}: DraftHeaderProps) {
  const publish = usePublish(onPublished);
  const publishBusy = publish.state.step === 'confirm' || publish.state.step === 'publishing';
  const description = version ? (
    <span className="inline-flex items-center gap-2">
      Version {version.versionNo}
      <Badge tone={version.status === 'DRAFT' ? 'warning' : 'success'}>{version.status}</Badge>
    </span>
  ) : (
    'Generate and edit the draft allocation.'
  );

  return (
    <>
      <PageHeader
        title="Draft roster"
        description={description}
        actions={
          <>
            <Button
              onClick={() => onGenerate('fill')}
              loading={generating === 'fill'}
              disabled={generating !== null}
              title="Fill open seats and standby; keeps every existing assignment"
            >
              Generate (fill)
            </Button>
            {version && (
              <ConfirmButton
                label="Reset and generate"
                prompt="Remove all assignments and generate again?"
                confirmLabel="Reset"
                size="md"
                onConfirm={() => onGenerate('reset')}
                loading={generating === 'reset'}
                disabled={generating !== null}
              />
            )}
            {version && (
              <Button onClick={publish.ask} disabled={generating !== null || publishBusy}>
                Publish
              </Button>
            )}
          </>
        }
      />
      <PublishResult
        state={publish.state}
        versionNo={version?.versionNo ?? null}
        openSeats={summary?.openSeats ?? 0}
        openStandby={summary?.openStandby ?? 0}
        onConfirm={() => void publish.confirm()}
        onDismiss={publish.dismiss}
      />
    </>
  );
}
