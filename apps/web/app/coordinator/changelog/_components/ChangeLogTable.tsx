// One page of change log rows: when, what, which version, who, and a readable description.
import Link from 'next/link';
import { Badge, Card, Table, TBody, TD, TH, THead, TR, type BadgeTone } from '@/components/ui';
import {
  ACTION_LABELS,
  describeChange,
  formatTimestamp,
  type ChangeAction,
  type ChangeLogItem,
  type ChangeLookups,
} from '@/lib/publishing';

/** Colour by meaning: publishing is the big event, removals and cancellations need attention. */
const ACTION_TONES: Record<ChangeAction, BadgeTone> = {
  DRAFT_CREATED: 'neutral',
  ALLOCATION_GENERATED: 'primary',
  ASSIGNMENT_ADDED: 'info',
  ASSIGNMENT_REPLACED: 'info',
  ASSIGNMENT_REMOVED: 'warning',
  VERSION_PUBLISHED: 'success',
  CANCELLATION_REQUESTED: 'warning',
  CANCELLATION_APPROVED: 'success',
  CANCELLATION_REJECTED: 'danger',
  STANDBY_ACTIVATED: 'primary',
};

type ChangeLogTableProps = { items: ChangeLogItem[]; lookups: ChangeLookups };

/** The rows newest first, as the API returns them. */
export function ChangeLogTable({ items, lookups }: ChangeLogTableProps) {
  return (
    <Card>
      <Table>
        <THead>
          <tr>
            <TH className="w-48">When</TH>
            <TH className="w-48">Action</TH>
            <TH>Version</TH>
            <TH>By</TH>
            <TH>Description</TH>
          </tr>
        </THead>
        <TBody>
          {items.map((item) => (
            <TR key={item.id} className="align-top">
              <TD className="whitespace-nowrap tabular-nums">{formatTimestamp(item.at)}</TD>
              <TD className="whitespace-nowrap">
                <Badge tone={ACTION_TONES[item.action] ?? 'neutral'}>
                  {ACTION_LABELS[item.action] ?? item.action}
                </Badge>
              </TD>
              <TD className="whitespace-nowrap">
                {item.versionId !== null ? (
                  <Link
                    href={`/coordinator/versions/${item.versionId}`}
                    className="text-indigo-600 hover:text-indigo-500"
                  >
                    v{item.versionNo}
                  </Link>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </TD>
              <TD className="whitespace-nowrap">{item.actor.name}</TD>
              <TD className="text-slate-900">{describeChange(item, lookups)}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
