// What the draft page shows when there is no draft roster to edit.
import Link from 'next/link';
import { Alert, Card, CardContent } from '@/components/ui';

/** No draft yet; or, when `reviseMessage` is set, a published roster must be revised first. */
export function EmptyState({ reviseMessage }: { reviseMessage: string | null }) {
  if (reviseMessage) {
    return (
      <Alert tone="warning" title="Revise the published roster first">
        <p>{reviseMessage}</p>
        <p className="mt-2">
          Open{' '}
          <Link href="/coordinator/versions" className="font-medium underline">
            Versions
          </Link>{' '}
          to make a new draft from the latest published roster.
        </p>
      </Alert>
    );
  }
  return (
    <Card>
      <CardContent className="py-12 text-center">
        <p className="text-base font-medium text-slate-900">There is no draft roster yet.</p>
        <p className="mt-1 text-sm text-slate-500">
          Press <span className="font-medium">Generate (fill)</span> to create version 1 and fill
          every seat the rules allow.
        </p>
      </CardContent>
    </Card>
  );
}
