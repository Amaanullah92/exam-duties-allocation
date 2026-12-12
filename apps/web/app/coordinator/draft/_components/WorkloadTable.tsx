// Duties and hours of every staff member in the draft, so the coordinator can see the spread (V6).
import {
  Badge,
  Card,
  CardHeader,
  CardTitle,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { compareCodes, type WorkloadRow } from '@/lib/draft-roster';
import { formatHours } from '@/lib/time';

/** Every staff member with duty count and hours, sorted by code. Standby does not count. */
export function WorkloadTable({ workload }: { workload: WorkloadRow[] }) {
  const rows = [...workload].sort((a, b) => compareCodes(a.code, b.code));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Workload</CardTitle>
        <p className="text-sm text-slate-500">Primary duties only; standby is not counted.</p>
      </CardHeader>
      <Table>
        <THead>
          <tr>
            <TH>Code</TH>
            <TH>Name</TH>
            <TH className="text-right">Duties</TH>
            <TH className="text-right">Hours</TH>
          </tr>
        </THead>
        <TBody>
          {rows.length === 0 && (
            <TR>
              <TD colSpan={4} className="text-slate-500">
                No staff yet.
              </TD>
            </TR>
          )}
          {rows.map((row) => (
            <TR key={row.id}>
              <TD className="font-medium text-slate-900">{row.code}</TD>
              <TD>
                {row.name}
                {!row.active && (
                  <Badge tone="danger" className="ml-2">
                    Inactive
                  </Badge>
                )}
              </TD>
              <TD className="text-right tabular-nums">{row.duties}</TD>
              <TD className="text-right tabular-nums">{formatHours(row.hours)}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
