// Coloured label for a version's status, the same on every publishing screen.
import { Badge } from '@/components/ui';
import type { VersionStatus } from '@/lib/publishing';

/** DRAFT in amber (still changing), PUBLISHED in green (frozen). */
export function StatusBadge({ status }: { status: VersionStatus }) {
  return <Badge tone={status === 'DRAFT' ? 'warning' : 'success'}>{status}</Badge>;
}
