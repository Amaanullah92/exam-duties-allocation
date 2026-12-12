// The roster grid: one block per session, grouped by date, with a row per room and a standby row.
import {
  Badge,
  Button,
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
import type { AssignmentView, RosterGrid as Grid, SessionBlock, Slot } from '@/lib/draft-roster';
import { formatDate, formatTimeRange } from '@/lib/time';
import { ConfirmButton } from './ConfirmButton';

type GridActions = {
  removingId: number | null;
  onOpenSlot: (slot: Slot) => void;
  onReplace: (assignment: AssignmentView) => void;
  onRemove: (assignment: AssignmentView) => void;
};

/** Every session of the exam period, with who sits in each room and which seats are open. */
export function RosterGrid({ grid, ...actions }: { grid: Grid } & GridActions) {
  if (grid.dates.length === 0) {
    return (
      <Card className="px-5 py-8 text-center text-sm text-slate-500">
        No exam sessions yet. Add sessions and rooms on the Sessions page.
      </Card>
    );
  }
  return (
    <div className="space-y-6">
      {grid.dates.map((group) => (
        <section key={group.date} aria-labelledby={`date-${group.date}`}>
          <h2 id={`date-${group.date}`} className="mb-2 text-lg font-semibold text-slate-900">
            {formatDate(group.date)}
          </h2>
          <div className="space-y-4">
            {group.sessions.map((block) => (
              <SessionCard key={block.session.id} block={block} {...actions} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** One session: a table with a row per room and a final standby row. */
function SessionCard({ block, ...actions }: { block: SessionBlock } & GridActions) {
  const { session, rooms, standby } = block;
  const when = `${formatDate(session.date)} ${formatTimeRange(session.startMin, session.endMin)}`;
  return (
    <Card>
      <CardHeader className="py-3">
        <CardTitle>
          {formatTimeRange(session.startMin, session.endMin)}
          {session.label && (
            <span className="ml-2 text-sm font-normal text-slate-500">{session.label}</span>
          )}
        </CardTitle>
      </CardHeader>
      <Table className="table-fixed">
        <THead>
          <tr>
            <TH className="w-32">Room</TH>
            <TH className="w-56">Course</TH>
            <TH className="w-20">Required</TH>
            <TH>Invigilators</TH>
          </tr>
        </THead>
        <TBody>
          {rooms.length === 0 && (
            <TR>
              <TD colSpan={4} className="text-slate-500">
                No rooms in this session.
              </TD>
            </TR>
          )}
          {rooms.map((row) => (
            <TR key={row.sessionRoom.id}>
              <TD className="font-medium text-slate-900">{row.sessionRoom.room.name}</TD>
              <TD>
                {row.sessionRoom.courseCode}
                <span className="block truncate text-xs text-slate-500">
                  {row.sessionRoom.courseTitle}
                </span>
              </TD>
              <TD>
                {row.assigned.length}/{row.sessionRoom.required}
                {row.overRequired && (
                  <Badge tone="warning" className="mt-1 block w-fit">
                    Over required
                  </Badge>
                )}
              </TD>
              <TD>
                <SlotCell
                  assigned={row.assigned}
                  openNos={row.openSeatNos}
                  openLabel="Open seat"
                  slot={{
                    kind: 'PRIMARY',
                    sessionRoomId: row.sessionRoom.id,
                    title: `${row.sessionRoom.room.name} · ${row.sessionRoom.courseCode} · ${when}`,
                  }}
                  {...actions}
                />
              </TD>
            </TR>
          ))}
          <TR className="bg-slate-50/60">
            <TD className="font-medium text-slate-900">Standby</TD>
            <TD className="text-slate-500">Whole session</TD>
            <TD>
              {standby.assigned.length}/{standby.standbyCount}
              {standby.overCount && (
                <Badge tone="warning" className="mt-1 block w-fit">
                  Over required
                </Badge>
              )}
            </TD>
            <TD>
              {standby.standbyCount === 0 && standby.assigned.length === 0 ? (
                <span className="text-slate-500">No standby needed</span>
              ) : (
                <SlotCell
                  assigned={standby.assigned}
                  openNos={standby.openPositionNos}
                  openLabel="Open standby"
                  slot={{ kind: 'STANDBY', sessionId: session.id, title: `Standby · ${when}` }}
                  {...actions}
                />
              )}
            </TD>
          </TR>
        </TBody>
      </Table>
    </Card>
  );
}

type SlotCellProps = GridActions & {
  assigned: AssignmentView[];
  openNos: number[];
  openLabel: string;
  slot: Slot;
};

/** The people in a room or standby pool, then one clickable button per open place. */
function SlotCell({ assigned, openNos, openLabel, slot, ...actions }: SlotCellProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {assigned.map((a) => (
        <AssignedStaff key={a.id} assignment={a} {...actions} />
      ))}
      {openNos.map((no) => (
        <button
          key={no}
          type="button"
          onClick={() => actions.onOpenSlot(slot)}
          className="rounded-md border border-dashed border-amber-400 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          {openLabel}
        </button>
      ))}
    </div>
  );
}

/** One assigned person: name, code, AUTO or MANUAL, with Replace and Remove. */
function AssignedStaff({
  assignment: a,
  removingId,
  onReplace,
  onRemove,
}: { assignment: AssignmentView } & GridActions) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1">
      <div className="leading-tight">
        <span className="text-sm font-medium text-slate-900">{a.staff.name}</span>
        <span className="block text-xs text-slate-500">{a.staff.code}</span>
      </div>
      <Badge tone={a.source === 'MANUAL' ? 'primary' : 'neutral'}>{a.source}</Badge>
      <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => onReplace(a)}>
        Replace
      </Button>
      <ConfirmButton
        label="Remove"
        prompt="Remove?"
        variant="ghost"
        onConfirm={() => onRemove(a)}
        loading={removingId === a.id}
      />
    </div>
  );
}
