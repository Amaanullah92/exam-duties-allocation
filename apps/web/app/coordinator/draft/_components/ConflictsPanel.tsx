// Draft rows that break a rule now (for example after new unavailability), with fix actions.
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  ConfirmButton,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import type { AssignmentView, ConflictRow } from '@/lib/draft-roster';
import { formatDate, formatTimeRange } from '@/lib/time';
import { ReasonList } from './ReasonList';

type ConflictsPanelProps = {
  conflicts: ConflictRow[];
  removingId: number | null;
  onReplace: (assignment: AssignmentView) => void;
  onRemove: (assignment: AssignmentView) => void;
};

/** Each conflicting row with staff, session, room, every reason, and Replace or Remove. */
export function ConflictsPanel({
  conflicts,
  removingId,
  onReplace,
  onRemove,
}: ConflictsPanelProps) {
  return (
    // The id lets the publish refusal link here.
    <Card id="conflicts" className="scroll-mt-4 border-red-200">
      <CardHeader className="bg-red-50/60">
        <CardTitle className="text-red-800">
          Conflicts <Badge tone="danger">{conflicts.length}</Badge>
        </CardTitle>
        <p className="text-sm text-red-700">These rows break a rule now. Replace or remove them.</p>
      </CardHeader>
      <Table>
        <THead>
          <tr>
            <TH>Staff</TH>
            <TH>Session</TH>
            <TH>Room</TH>
            <TH>Reasons</TH>
            <TH className="text-right">Actions</TH>
          </tr>
        </THead>
        <TBody>
          {conflicts.map(({ assignment: a, reasons }) => (
            <TR key={a.id}>
              <TD className="whitespace-nowrap">
                <span className="font-medium text-slate-900">{a.staff.name}</span>
                <span className="block text-xs text-slate-500">{a.staff.code}</span>
              </TD>
              <TD className="whitespace-nowrap">
                {formatDate(a.session.date)}
                <span className="block text-xs text-slate-500">
                  {formatTimeRange(a.session.startMin, a.session.endMin)}
                </span>
              </TD>
              <TD className="whitespace-nowrap">
                {a.sessionRoom ? (
                  <>
                    {a.sessionRoom.room.name}
                    <span className="block text-xs text-slate-500">{a.sessionRoom.courseCode}</span>
                  </>
                ) : (
                  'Standby'
                )}
              </TD>
              <TD>
                <ReasonList reasons={reasons} className="text-red-800" />
              </TD>
              <TD className="whitespace-nowrap text-right">
                <div className="inline-flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => onReplace(a)}>
                    Replace
                  </Button>
                  <ConfirmButton
                    label="Remove"
                    prompt="Remove?"
                    onConfirm={() => onRemove(a)}
                    loading={removingId === a.id}
                  />
                </div>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
