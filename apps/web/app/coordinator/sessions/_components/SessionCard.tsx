'use client';

// One exam session as a card: time, label and standby count, with the rooms used in it.
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmButton,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import {
  ROOM_TYPE_LABELS,
  requiredText,
  type ExamSession,
  type SessionRoom,
} from '@/lib/masterdata';
import { formatTimeRange } from '@/lib/time';

type SessionCardProps = {
  session: ExamSession;
  /** Key of the delete in progress ("session-3" or "room-12"), so its button shows a spinner. */
  busyKey: string | null;
  onEdit: () => void;
  onDelete: () => void;
  onAddRoom: () => void;
  onEditRoom: (sessionRoom: SessionRoom) => void;
  onRemoveRoom: (sessionRoom: SessionRoom) => void;
};

/** Draws a session and its rooms. The required count shown is the API's resolved value. */
export function SessionCard({
  session,
  busyKey,
  onEdit,
  onDelete,
  onAddRoom,
  onEditRoom,
  onRemoveRoom,
}: SessionCardProps) {
  const totalRequired = session.sessionRooms.reduce((sum, sr) => sum + sr.required, 0);
  const busy = busyKey !== null;

  return (
    <Card>
      <CardHeader className="flex-wrap py-3">
        <div className="min-w-0">
          <p className="text-base font-semibold text-slate-900">
            {formatTimeRange(session.startMin, session.endMin)}
            {session.label && (
              <span className="ml-2 text-sm font-normal text-slate-500">{session.label}</span>
            )}
          </p>
          <p className="text-xs text-slate-500">
            Standby: {session.standbyCount} · Rooms: {session.sessionRooms.length} · Invigilators
            needed: {totalRequired}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onAddRoom}>
            Add room
          </Button>
          <Button size="sm" variant="secondary" onClick={onEdit}>
            Edit session
          </Button>
          <ConfirmButton
            label="Delete session"
            prompt="Delete this session and its rooms?"
            confirmLabel="Delete"
            variant="ghost"
            loading={busyKey === `session-${session.id}`}
            disabled={busy}
            onConfirm={onDelete}
          />
        </div>
      </CardHeader>

      {session.sessionRooms.length === 0 ? (
        <p className="px-5 py-4 text-sm text-slate-500">
          No rooms in this session yet. Press Add room.
        </p>
      ) : (
        <Table>
          <THead>
            <tr>
              <TH>Room</TH>
              <TH>Course</TH>
              <TH>Required</TH>
              <TH className="text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {session.sessionRooms.map((sr) => (
              <TR key={sr.id}>
                <TD className="whitespace-nowrap">
                  <span className="font-medium text-slate-900">{sr.room.name}</span>{' '}
                  <Badge tone={sr.room.type === 'CLASSROOM' ? 'neutral' : 'info'}>
                    {ROOM_TYPE_LABELS[sr.room.type]}
                  </Badge>
                </TD>
                <TD>
                  <span className="font-medium text-slate-900">{sr.courseCode}</span>{' '}
                  <span className="text-slate-500">{sr.courseTitle}</span>
                </TD>
                <TD className="whitespace-nowrap">{requiredText(sr)}</TD>
                <TD>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="secondary" onClick={() => onEditRoom(sr)}>
                      Edit
                    </Button>
                    <ConfirmButton
                      label="Remove"
                      prompt={`Remove ${sr.room.name}?`}
                      confirmLabel="Remove"
                      variant="ghost"
                      loading={busyKey === `room-${sr.id}`}
                      disabled={busy}
                      onConfirm={() => onRemoveRoom(sr)}
                    />
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
