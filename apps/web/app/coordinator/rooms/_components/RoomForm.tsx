'use client';

// Side panel form to add a room or edit one. Saving sends POST /rooms or PATCH /rooms/:id.
import { useState } from 'react';
import { Alert, Button, SidePanel } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import {
  ROOM_FIELDS,
  ROOM_TYPES,
  ROOM_TYPE_LABELS,
  roomBody,
  roomFormFrom,
  type Room,
  type RoomForm as RoomFormValues,
} from '@/lib/masterdata';
import { SelectField, TextField } from '../../_masterdata/fields';
import { useApiForm } from '../../_masterdata/useApiForm';

type RoomFormProps = {
  room: Room | null;
  onSaved: (saved: Room) => void;
  onClose: () => void;
};

const FORM_ID = 'room-form';

/** Add (room = null) or edit a room. API errors show under the field or as an alert in the panel. */
export function RoomForm({ room, onSaved, onClose }: RoomFormProps) {
  const [values, setValues] = useState<RoomFormValues>(() => roomFormFrom(room));
  const { saving, fieldErrors, alert, submit, clearField } = useApiForm(ROOM_FIELDS);
  const set = (field: keyof RoomFormValues) => (value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    clearField(field);
  };

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const saved = await submit(() =>
      apiFetch<Room>(room ? `/rooms/${room.id}` : '/rooms', {
        method: room ? 'PATCH' : 'POST',
        body: roomBody(values),
      }),
    );
    if (saved) onSaved(saved);
  }

  return (
    <SidePanel
      title={room ? `Edit ${room.name}` : 'Add room'}
      description="The type sets how many invigilators a session room needs by default."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={saving}>
            {room ? 'Save changes' : 'Add room'}
          </Button>
        </>
      }
    >
      {alert && <Alert tone="error">{alert}</Alert>}
      <form id={FORM_ID} onSubmit={save} className="space-y-4" noValidate>
        <TextField
          id="room-name"
          label="Name"
          value={values.name}
          onChange={set('name')}
          error={fieldErrors.name}
          autoFocus
        />
        <SelectField
          id="room-type"
          label="Type"
          value={values.type}
          onChange={set('type')}
          error={fieldErrors.type}
          options={ROOM_TYPES.map((type) => ({ value: type, label: ROOM_TYPE_LABELS[type] }))}
        />
        <TextField
          id="room-capacity"
          label="Capacity (optional)"
          type="number"
          min={1}
          value={values.capacity}
          onChange={set('capacity')}
          error={fieldErrors.capacity}
          hint="Number of seats. Leave empty if not known."
        />
      </form>
    </SidePanel>
  );
}
