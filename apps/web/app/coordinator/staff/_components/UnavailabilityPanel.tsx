'use client';

// Side panel with one staff member's unavailability: the saved ranges with delete, and a form
// to add more in one of three modes (whole day, pick sessions, custom range).
import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, ConfirmButton, FieldError, SidePanel, cn } from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';
import {
  UNAVAILABILITY_FIELDS,
  emptyUnavailabilityForm,
  groupSessionsByDate,
  unavailabilityBody,
  unavailabilityTimeText,
  type ExamSession,
  type StaffMember,
  type Unavailability,
  type UnavailabilityForm,
  type UnavailabilityMode,
} from '@/lib/masterdata';
import { pluralize } from '@/lib/plural';
import { formatDate, formatTimeRange } from '@/lib/time';
import { TextField } from '../../_masterdata/fields';
import { LoadingLine } from '../../_masterdata/PageStatus';
import { useApiForm } from '../../_masterdata/useApiForm';

const MODES: Array<{ value: UnavailabilityMode; label: string }> = [
  { value: 'WHOLE_DAY', label: 'Whole day' },
  { value: 'SESSIONS', label: 'Pick sessions' },
  { value: 'RANGE', label: 'Custom range' },
];

type Loaded = { ranges: Unavailability[]; sessions: ExamSession[] };

/** Loads the member's ranges and all sessions (for the checkboxes) together, and reloads after every change. */
export function UnavailabilityPanel({
  member,
  onClose,
}: {
  member: StaffMember;
  onClose: () => void;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [form, setForm] = useState<UnavailabilityForm>(emptyUnavailabilityForm);
  const { saving, fieldErrors, alert, submit, clearField } = useApiForm(UNAVAILABILITY_FIELDS);
  const base = `/staff/${member.id}/unavailability`;

  const reload = useCallback(async () => {
    try {
      const [ranges, sessions] = await Promise.all([
        apiFetch<Unavailability[]>(base),
        apiFetch<ExamSession[]>('/sessions'),
      ]);
      setLoaded({ ranges, sessions });
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [base]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const set = (field: 'date' | 'startMin' | 'endMin' | 'note') => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    clearField(field);
  };

  function toggleSession(id: number) {
    clearField('sessionIds');
    setForm((current) => ({
      ...current,
      sessionIds: current.sessionIds.includes(id)
        ? current.sessionIds.filter((s) => s !== id)
        : [...current.sessionIds, id],
    }));
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    const created = await submit(() =>
      apiFetch<Unavailability[]>(base, { method: 'POST', body: unavailabilityBody(form) }),
    );
    if (!created) return;
    setMessage({ tone: 'success', text: `Added ${pluralize(created.length, 'range', 'ranges')}.` });
    // Keep the mode so several entries of the same kind are quick to add.
    setForm({ ...emptyUnavailabilityForm(), mode: form.mode });
    await reload();
  }

  async function remove(range: Unavailability) {
    setDeletingId(range.id);
    setMessage(null);
    try {
      await apiFetch(`${base}/${range.id}`, { method: 'DELETE' });
      setMessage({ tone: 'success', text: 'Range deleted.' });
    } catch (err) {
      setMessage({ tone: 'error', text: errorMessage(err) });
    } finally {
      setDeletingId(null);
    }
    await reload();
  }

  return (
    <SidePanel
      title={`Unavailability · ${member.code}`}
      description={`${member.name}. The allocation never assigns them during these times.`}
      onClose={onClose}
    >
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      {loadError && <Alert tone="error">{loadError}</Alert>}
      {!loaded && !loadError && <LoadingLine text="Loading unavailability…" />}

      {loaded && (
        <>
          <section aria-labelledby="unavailability-list-title">
            <h3
              id="unavailability-list-title"
              className="mb-2 text-sm font-semibold text-slate-900"
            >
              Saved ({loaded.ranges.length})
            </h3>
            {loaded.ranges.length === 0 ? (
              <p className="rounded-md border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-500">
                No unavailability recorded.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
                {loaded.ranges.map((range) => (
                  <li key={range.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">
                        {formatDate(range.date)} · {unavailabilityTimeText(range)}
                      </p>
                      {range.note && <p className="text-xs text-slate-500">{range.note}</p>}
                    </div>
                    <ConfirmButton
                      label="Delete"
                      prompt="Delete?"
                      confirmLabel="Delete"
                      variant="ghost"
                      loading={deletingId === range.id}
                      disabled={deletingId !== null}
                      onConfirm={() => void remove(range)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <form
            onSubmit={add}
            noValidate
            className="space-y-4 rounded-md border border-slate-200 p-4"
            aria-labelledby="unavailability-add-title"
          >
            <h3 id="unavailability-add-title" className="text-sm font-semibold text-slate-900">
              Add unavailability
            </h3>
            {alert && <Alert tone="error">{alert}</Alert>}

            <fieldset>
              <legend className="sr-only">How to enter it</legend>
              <div className="grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1">
                {MODES.map((mode) => (
                  <label
                    key={mode.value}
                    className={cn(
                      'cursor-pointer rounded px-2 py-1.5 text-center text-sm font-medium',
                      form.mode === mode.value
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900',
                    )}
                  >
                    <input
                      type="radio"
                      name="unavailability-mode"
                      value={mode.value}
                      checked={form.mode === mode.value}
                      onChange={() => setForm((current) => ({ ...current, mode: mode.value }))}
                      className="sr-only"
                    />
                    {mode.label}
                  </label>
                ))}
              </div>
            </fieldset>

            {form.mode !== 'SESSIONS' && (
              <TextField
                id="unavailability-date"
                label="Date"
                type="date"
                value={form.date}
                onChange={set('date')}
                error={fieldErrors.date}
              />
            )}

            {form.mode === 'RANGE' && (
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  id="unavailability-start"
                  label="From"
                  type="time"
                  value={form.startMin}
                  onChange={set('startMin')}
                  error={fieldErrors.startMin}
                />
                <TextField
                  id="unavailability-end"
                  label="To"
                  type="time"
                  value={form.endMin}
                  onChange={set('endMin')}
                  error={fieldErrors.endMin}
                />
              </div>
            )}

            {form.mode === 'SESSIONS' && (
              <SessionPicker
                sessions={loaded.sessions}
                selected={form.sessionIds}
                onToggle={toggleSession}
                error={fieldErrors.sessionIds}
              />
            )}

            <TextField
              id="unavailability-note"
              label="Note (optional)"
              placeholder="On leave, conference…"
              value={form.note}
              onChange={set('note')}
              error={fieldErrors.note}
            />

            <div className="flex justify-end">
              <Button type="submit" loading={saving}>
                Add
              </Button>
            </div>
          </form>
        </>
      )}
    </SidePanel>
  );
}

type SessionPickerProps = {
  sessions: ExamSession[];
  selected: number[];
  onToggle: (id: number) => void;
  error?: string;
};

/** Checkboxes for the real exam sessions, grouped by date, with time and label. */
function SessionPicker({ sessions, selected, onToggle, error }: SessionPickerProps) {
  if (sessions.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No sessions yet: add them on the Sessions page first.
      </p>
    );
  }
  return (
    <fieldset aria-describedby={error ? 'unavailability-sessions-error' : undefined}>
      <legend className="mb-1.5 text-sm font-medium text-slate-700">
        Sessions ({selected.length} picked)
      </legend>
      <div className="max-h-56 space-y-3 overflow-y-auto rounded-md border border-slate-200 p-3">
        {groupSessionsByDate(sessions).map((day) => (
          <div key={day.date}>
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              {formatDate(day.date)}
            </p>
            {day.sessions.map((session) => (
              <label key={session.id} className="mt-1 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selected.includes(session.id)}
                  onChange={() => onToggle(session.id)}
                  className="size-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-slate-900">
                  {formatTimeRange(session.startMin, session.endMin)}
                </span>
                {session.label && <span className="text-slate-500">{session.label}</span>}
              </label>
            ))}
          </div>
        ))}
      </div>
      <FieldError id="unavailability-sessions-error">{error}</FieldError>
    </fieldset>
  );
}
