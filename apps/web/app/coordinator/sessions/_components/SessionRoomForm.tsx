'use client';

// Side panel form to add a room to a session (with its course) or edit it, including the
// optional override of how many invigilators it needs.
import Link from 'next/link';
import { useState } from 'react';
import { Alert, Button, SidePanel } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import {
  ROOM_TYPE_LABELS,
  SESSION_ROOM_FIELDS,
  sessionRoomBody,
  sessionRoomFormFrom,
  sessionTitle,
  type ExamSession,
  type Room,
  type SessionRoom,
  type SessionRoomForm as SessionRoomFormValues,
} from '@/lib/masterdata';
import { SelectField, TextField } from '../../_masterdata/fields';
import { useApiForm } from '../../_masterdata/useApiForm';

type SessionRoomFormProps = {
  session: ExamSession;
  sessionRoom: SessionRoom | null;
  rooms: Room[];
  onSaved: (saved: SessionRoom) => void;
  onClose: () => void;
};

const FORM_ID = 'session-room-form';

/** Add (sessionRoom = null) or edit a session room. Sends POST or PATCH /sessions/:id/rooms. */
export function SessionRoomForm({
  session,
  sessionRoom,
  rooms,
  onSaved,
  onClose,
}: SessionRoomFormProps) {
  const [values, setValues] = useState<SessionRoomFormValues>(() =>
    sessionRoomFormFrom(sessionRoom),
  );
  const { saving, fieldErrors, alert, submit, clearField } = useApiForm(SESSION_ROOM_FIELDS);
  const set = (field: keyof SessionRoomFormValues) => (value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    clearField(field);
  };
  const picked = rooms.find((room) => String(room.id) === values.roomId);
  const base = `/sessions/${session.id}/rooms`;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const saved = await submit(() =>
      apiFetch<SessionRoom>(sessionRoom ? `${base}/${sessionRoom.id}` : base, {
        method: sessionRoom ? 'PATCH' : 'POST',
        body: sessionRoomBody(values),
      }),
    );
    if (saved) onSaved(saved);
  }

  return (
    <SidePanel
      title={sessionRoom ? `Edit ${sessionRoom.room.name}` : 'Add room to session'}
      description={sessionTitle(session)}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={saving} disabled={rooms.length === 0}>
            {sessionRoom ? 'Save changes' : 'Add room'}
          </Button>
        </>
      }
    >
      {alert && <Alert tone="error">{alert}</Alert>}
      {rooms.length === 0 ? (
        <Alert tone="warning" title="There are no rooms yet">
          Add rooms on the{' '}
          <Link href="/coordinator/rooms" className="font-medium underline">
            Rooms
          </Link>{' '}
          page first.
        </Alert>
      ) : (
        <form id={FORM_ID} onSubmit={save} className="space-y-4" noValidate>
          <SelectField
            id="session-room-room"
            label="Room"
            value={values.roomId}
            onChange={set('roomId')}
            error={fieldErrors.roomId}
            placeholder="Choose a room"
            options={rooms.map((room) => ({
              value: String(room.id),
              label: `${room.name} (${ROOM_TYPE_LABELS[room.type]})`,
            }))}
          />
          <TextField
            id="session-room-code"
            label="Course code"
            placeholder="CSC-201"
            value={values.courseCode}
            onChange={set('courseCode')}
            error={fieldErrors.courseCode}
          />
          <TextField
            id="session-room-title"
            label="Course title"
            value={values.courseTitle}
            onChange={set('courseTitle')}
            error={fieldErrors.courseTitle}
          />
          <TextField
            id="session-room-override"
            label="Required invigilators (optional override)"
            type="number"
            min={1}
            value={values.requiredOverride}
            onChange={set('requiredOverride')}
            error={fieldErrors.requiredOverride}
            hint={
              picked
                ? `Leave empty to use the ${ROOM_TYPE_LABELS[picked.type].toLowerCase()} default of ${picked.defaultRequired}.`
                : 'Leave empty to use the room type default.'
            }
          />
        </form>
      )}
    </SidePanel>
  );
}
