'use client';

// Side panel form to add a staff member (with their login) or edit one.
// Saving sends POST /staff or PATCH /staff/:id; the API checks every rule, including maxPerDay <= maxDuties.
import { useState } from 'react';
import { Alert, Button, SidePanel } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import {
  STAFF_FIELDS,
  staffBody,
  staffFormFrom,
  type StaffForm as StaffFormValues,
  type StaffMember,
} from '@/lib/masterdata';
import { TextField } from '../../_masterdata/fields';
import { useApiForm } from '../../_masterdata/useApiForm';

type StaffFormProps = {
  member: StaffMember | null;
  onSaved: (saved: StaffMember) => void;
  onClose: () => void;
};

const FORM_ID = 'staff-form';

/** Add (member = null) or edit a staff member. API errors show under the field or as an alert. */
export function StaffForm({ member, onSaved, onClose }: StaffFormProps) {
  const isCreate = member === null;
  const [values, setValues] = useState<StaffFormValues>(() => staffFormFrom(member));
  const { saving, fieldErrors, alert, submit, clearField } = useApiForm(STAFF_FIELDS);
  const set = (field: keyof StaffFormValues) => (value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    clearField(field);
  };

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const saved = await submit(() =>
      apiFetch<StaffMember>(isCreate ? '/staff' : `/staff/${member.id}`, {
        method: isCreate ? 'POST' : 'PATCH',
        body: staffBody(values, isCreate),
      }),
    );
    if (saved) onSaved(saved);
  }

  return (
    <SidePanel
      title={isCreate ? 'Add staff member' : `Edit ${member.code}`}
      description={
        isCreate
          ? 'This also creates their login with the email and initial password.'
          : member.name
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={saving}>
            {isCreate ? 'Add staff member' : 'Save changes'}
          </Button>
        </>
      }
    >
      {alert && <Alert tone="error">{alert}</Alert>}
      <form id={FORM_ID} onSubmit={save} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-3">
          <TextField
            id="staff-code"
            label="Code"
            placeholder="T-014"
            value={values.code}
            onChange={set('code')}
            error={fieldErrors.code}
            autoFocus
          />
          <TextField
            id="staff-department"
            label="Department"
            value={values.department}
            onChange={set('department')}
            error={fieldErrors.department}
          />
        </div>
        <TextField
          id="staff-name"
          label="Name"
          value={values.name}
          onChange={set('name')}
          error={fieldErrors.name}
        />
        <TextField
          id="staff-designation"
          label="Designation"
          placeholder="Lecturer"
          value={values.designation}
          onChange={set('designation')}
          error={fieldErrors.designation}
        />
        <TextField
          id="staff-email"
          label="Login email"
          type="email"
          value={values.email}
          onChange={set('email')}
          error={fieldErrors.email}
        />
        {isCreate && (
          <TextField
            id="staff-password"
            label="Initial password"
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={set('password')}
            error={fieldErrors.password}
            hint="At least 8 characters. Give it to the staff member to log in."
          />
        )}
        <div className="grid grid-cols-2 gap-3">
          <TextField
            id="staff-max-duties"
            label="Max duties (total)"
            type="number"
            min={1}
            value={values.maxDuties}
            onChange={set('maxDuties')}
            error={fieldErrors.maxDuties}
          />
          <TextField
            id="staff-max-per-day"
            label="Max per day"
            type="number"
            min={1}
            value={values.maxPerDay}
            onChange={set('maxPerDay')}
            error={fieldErrors.maxPerDay}
          />
        </div>
        <p className="text-xs text-slate-500">
          Defaults are 8 in total and 2 per day. Per day cannot be more than the total.
        </p>
      </form>
    </SidePanel>
  );
}
