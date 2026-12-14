// The versions list: one row per roster version, newest first, with a link to its detail page.
import Link from 'next/link';
import { Badge, Card, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { formatTimestamp, type VersionRow } from '@/lib/publishing';
import { StatusBadge } from './StatusBadge';

/** Version, status, when and by whom it was published, counts, and Open. */
export function VersionsTable({ versions }: { versions: VersionRow[] }) {
  const noById = new Map(versions.map((v) => [v.id, v.versionNo]));
  return (
    <Card>
      <Table>
        <THead>
          <tr>
            <TH>Version</TH>
            <TH>Status</TH>
            <TH>Published</TH>
            <TH>By</TH>
            <TH className="text-right">Assignments</TH>
            <TH className="text-right">Vacancies</TH>
            <TH className="text-right">
              <span className="sr-only">Actions</span>
            </TH>
          </tr>
        </THead>
        <TBody>
          {versions.map((v) => (
            <TR key={v.id}>
              <TD className="whitespace-nowrap">
                <span className="font-medium text-slate-900">Version {v.versionNo}</span>
                {v.basedOnId !== null && (
                  <span className="block text-xs text-slate-500">
                    Revised from version {noById.get(v.basedOnId) ?? '?'}
                  </span>
                )}
              </TD>
              <TD>
                <StatusBadge status={v.status} />
              </TD>
              <TD className="whitespace-nowrap">
                {v.publishedAt ? (
                  formatTimestamp(v.publishedAt)
                ) : (
                  <span className="text-slate-400">Not published</span>
                )}
              </TD>
              <TD>{v.publishedBy?.name ?? <span className="text-slate-400">—</span>}</TD>
              <TD className="text-right tabular-nums">{v.assignmentCount}</TD>
              <TD className="text-right tabular-nums">
                {v.vacancyCount > 0 ? <Badge tone="warning">{v.vacancyCount}</Badge> : 0}
              </TD>
              <TD className="text-right">
                <Link
                  href={`/coordinator/versions/${v.id}`}
                  className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
                >
                  Open<span className="sr-only"> version {v.versionNo}</span>
                </Link>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
