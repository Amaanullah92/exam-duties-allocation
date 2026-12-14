// Roster view by room: each room's sessions in date and time order with its invigilators (FR-10).
import { Card, CardHeader, CardTitle, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { formatSession, type RoomGroup, type StandbySlot } from '@/lib/publishing';
import { StaffRefList } from './StaffRefList';

type RoomViewProps = { groups: RoomGroup[]; standby: StandbySlot[] };

/** One card per room by name; standby is not tied to a room, so it gets its own card at the end. */
export function RoomView({ groups, standby }: RoomViewProps) {
  return (
    <div className="space-y-4">
      {groups.map(({ room, slots }) => (
        <Card key={room.id} data-print-group>
          <CardHeader>
            <CardTitle>{room.name}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH className="w-72">Date and time</TH>
                <TH>Course</TH>
                <TH>Invigilators</TH>
              </tr>
            </THead>
            <TBody>
              {slots.map((slot) => (
                <TR key={slot.sessionRoomId} className="align-top">
                  <TD className="whitespace-nowrap">{formatSession(slot.session)}</TD>
                  <TD>
                    {slot.courseCode}
                    <span className="block text-xs text-slate-500">{slot.courseTitle}</span>
                  </TD>
                  <TD>
                    <StaffRefList staff={slot.staff} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      ))}

      {standby.length > 0 && (
        <Card data-print-group>
          <CardHeader>
            <CardTitle>Standby</CardTitle>
            <p className="text-sm text-slate-500">On call for the whole session, not one room.</p>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH className="w-72">Date and time</TH>
                <TH>Standby staff</TH>
              </tr>
            </THead>
            <TBody>
              {standby.map((slot) => (
                <TR key={slot.session.id} className="align-top">
                  <TD className="whitespace-nowrap">{formatSession(slot.session)}</TD>
                  <TD>
                    <StaffRefList staff={slot.staff} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
