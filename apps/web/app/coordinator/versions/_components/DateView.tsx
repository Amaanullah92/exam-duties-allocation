// Roster view by date: each day, its sessions in time order, and who sits in each room (FR-10).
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
import type { DateGroup } from '@/lib/publishing';
import { formatDate, formatTimeRange } from '@/lib/time';
import { StaffRefList } from './StaffRefList';

/** One card per date; inside, a table per session with its rooms and then its standby people. */
export function DateView({ groups }: { groups: DateGroup[] }) {
  return (
    <div className="space-y-4">
      {groups.map((day) => (
        <Card key={day.date} data-print-group>
          <CardHeader>
            <CardTitle>{formatDate(day.date)}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH className="w-36">Time</TH>
                <TH>Room</TH>
                <TH>Course</TH>
                <TH>Invigilators</TH>
              </tr>
            </THead>
            <TBody>
              {day.sessions.map(({ session, rooms, standby }) => {
                const time = formatTimeRange(session.startMin, session.endMin);
                return [
                  ...rooms.map((r) => (
                    <TR key={`room-${r.sessionRoomId}`} className="align-top">
                      <TD className="whitespace-nowrap tabular-nums">{time}</TD>
                      <TD className="whitespace-nowrap font-medium text-slate-900">
                        {r.room.name}
                      </TD>
                      <TD>
                        {r.courseCode}
                        <span className="block text-xs text-slate-500">{r.courseTitle}</span>
                      </TD>
                      <TD>
                        <StaffRefList staff={r.staff} />
                      </TD>
                    </TR>
                  )),
                  standby.length > 0 && (
                    <TR key={`standby-${session.id}`} className="align-top bg-sky-50/40">
                      <TD className="whitespace-nowrap tabular-nums">{time}</TD>
                      <TD>
                        <Badge tone="info">Standby</Badge>
                      </TD>
                      <TD className="text-slate-400">—</TD>
                      <TD>
                        <StaffRefList staff={standby} />
                      </TD>
                    </TR>
                  ),
                ];
              })}
            </TBody>
          </Table>
        </Card>
      ))}
    </div>
  );
}
