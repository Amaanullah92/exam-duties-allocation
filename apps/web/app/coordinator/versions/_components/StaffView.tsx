// Roster view by staff: each person's duties with their duty count and total hours (FR-10).
import { Badge, Card, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { formatSession, type StaffGroup } from '@/lib/publishing';
import { formatHours } from '@/lib/time';

/** One row per person, by staff code. Standby is listed but not counted in duties or hours. */
export function StaffView({ groups }: { groups: StaffGroup[] }) {
  return (
    <Card>
      <Table>
        <THead>
          <tr>
            <TH>Staff</TH>
            <TH className="text-right">Duties</TH>
            <TH className="text-right">Hours</TH>
            <TH className="text-right">Standby</TH>
            <TH>Schedule</TH>
          </tr>
        </THead>
        <TBody>
          {groups.map((g) => (
            <TR key={g.staff.id} className="align-top">
              <TD className="whitespace-nowrap">
                <span className="font-medium text-slate-900">{g.staff.name}</span>
                <span className="block text-xs text-slate-500">{g.staff.code}</span>
              </TD>
              <TD className="text-right tabular-nums">{g.dutyCount}</TD>
              <TD className="whitespace-nowrap text-right tabular-nums">{formatHours(g.hours)}</TD>
              <TD className="text-right tabular-nums">{g.standbyCount}</TD>
              <TD>
                <ul className="space-y-0.5">
                  {g.duties.map((d) => (
                    <li key={d.assignmentId}>
                      <span className="whitespace-nowrap">{formatSession(d.session)}</span>
                      {d.room ? (
                        <span className="text-slate-500">
                          {' '}
                          · {d.room.name} · {d.courseCode}
                        </span>
                      ) : (
                        <>
                          {' '}
                          <Badge tone="info">Standby</Badge>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
