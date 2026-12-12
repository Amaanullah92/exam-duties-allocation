// Page title for the draft roster: version number, status and the two Generate actions.
import { Badge, Button, PageHeader } from '@/components/ui';
import type { DraftResponse } from '@/lib/draft-roster';
import { ConfirmButton } from './ConfirmButton';

type DraftHeaderProps = {
  version: DraftResponse['version'] | null;
  generating: 'fill' | 'reset' | null;
  onGenerate: (mode: 'fill' | 'reset') => void;
};

/** Title with version and status, plus "Generate (fill)" and a confirmed "Reset and generate". */
export function DraftHeader({ version, generating, onGenerate }: DraftHeaderProps) {
  const description = version ? (
    <span className="inline-flex items-center gap-2">
      Version {version.versionNo}
      <Badge tone={version.status === 'DRAFT' ? 'warning' : 'success'}>{version.status}</Badge>
    </span>
  ) : (
    'Generate and edit the draft allocation.'
  );

  return (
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
        </>
      }
    />
  );
}
