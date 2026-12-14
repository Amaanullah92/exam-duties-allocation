// The banner at the top of a version page: published versions are read only (V10).
import Link from 'next/link';
import { Alert } from '@/components/ui';
import type { VersionStatus } from '@/lib/publishing';

/** "Published, read only" with how to change it; or, for the draft, where to edit it. */
export function VersionBanner({ status }: { status: VersionStatus }) {
  if (status === 'PUBLISHED') {
    return (
      <Alert tone="info" title="Published, read only">
        This version is frozen and can never be changed. To change the roster, use{' '}
        <Link href="/coordinator/versions" className="font-medium underline">
          Revise
        </Link>{' '}
        on the Versions page to make a new draft, edit it, and publish it as a new version.
      </Alert>
    );
  }
  return (
    <Alert tone="warning" title="This is the current draft">
      It can still change and staff cannot see it yet. Edit it on the{' '}
      <Link href="/coordinator/draft" className="font-medium underline">
        Draft roster
      </Link>{' '}
      page.
    </Alert>
  );
}
