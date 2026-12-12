'use client';

// Side panel form to add an exam session or edit one: date, start, end, label and standby count.
import { useState } from 'react';
import { Alert, Button, SidePanel } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import {
  SESSION_FIELDS,
  sessionBody,
  sessionFormFrom,
  sessionTitle,
  type ExamSession,
  type SessionForm as SessionFormValues,
} from '@/lib/masterdata';
import { TextField } from '../../_masterdata/fields';
import { useApiForm } from '../../_masterdata/useApiForm';

type SessionFormProps = {
  session: ExamSession | null;
  onSaved: (saved: ExamSession) => void;
  onClose: () => void;
};

const FORM_ID = 'session-form';

/** Add (session = null) or edit a session. Sends POST /sessions or PATCH /sessions/:id. */
export function SessionForm({ session, onSaved, onClose }: SessionFormProps) {
  const [values, setValues] = useState<SessionFormValues>(() => sessionFormFrom(session));
  const { saving, fieldErrors, alert, submit, clearField } = useApiForm(SESSION_FIELDS);
  const set = (field: keyof SessionFormValues) => (value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    clearField(field);
  };

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const saved = await submit(() =>
      apiFetch<ExamSession>(session ? `/sessions/${session.id}` : '/sessions', {
        method: session ? 'PATCH' : 'POST',
        body: sessionBody(values),
      }),
    );
    if (saved) onSaved(saved);
  }

  return (
    <SidePanel
      title={session ? 'Edit session' : 'Add session'}
      description={
        session
          ? sessionTitle(session)
          : 'One exam time slot. Add the rooms after saving the session.'
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={saving}>
            {session ? 'Save changes' : 'Add session'}
          </Button>
        </>
      }
    >
      {alert && <Alert tone="error">{alert}</Alert>}
      <form id={FORM_ID} onSubmit={save} className="space-y-4" noValidate>
        <TextField
          id="session-date"
          label="Date"
          type="date"
          value={values.date}
          onChange={set('date')}
          error={fieldErrors.date}
          autoFocus
        />
        <div className="grid grid-cols-2 gap-3">
          <TextField
            id="session-start"
            label="Start"
            type="time"
            value={values.startMin}
            onChange={set('startMin')}
            error={fieldErrors.startMin}
          />
          <TextField
            id="session-end"
            label="End"
            type="time"
            value={values.endMin}
            onChange={set('endMin')}
            error={fieldErrors.endMin}
          />
        </div>
        {session && (
          <p className="text-xs text-slate-500">
            The date and time cannot change once a roster has duties in this session. The label and
            standby count can always change.
          </p>
        )}
        <TextField
          id="session-label"
          label="Label (optional)"
          placeholder="Morning paper"
          value={values.label}
          onChange={set('label')}
          error={fieldErrors.label}
        />
        <TextField
          id="session-standby"
          label="Standby count"
          type="number"
          min={0}
          value={values.standbyCount}
          onChange={set('standbyCount')}
          error={fieldErrors.standbyCount}
          hint="Staff on call for this slot. Default 1; 0 means nobody on call."
        />
      </form>
    </SidePanel>
  );
}
