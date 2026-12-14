// The change log filter form: action, version and a date range, with Apply and Clear.
import { useState } from 'react';
import { Button, Card, Input, Label } from '@/components/ui';
import {
  ACTION_LABELS,
  CHANGE_ACTIONS,
  EMPTY_FILTERS,
  type ChangeLogFilters as Filters,
  type VersionRow,
} from '@/lib/publishing';

// Same look as the shared Input, for the native selects.
const selectClass =
  'block h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

type ChangeLogFiltersProps = {
  value: Filters;
  versions: VersionRow[];
  onApply: (filters: Filters) => void;
  onClear: () => void;
};

/**
 * Edits a local copy of the filters and hands it over on Apply. The page puts the filters in the
 * URL, and the parent gives this form a new key when the URL changes, so it starts from the URL.
 */
export function ChangeLogFilters({ value, versions, onApply, onClear }: ChangeLogFiltersProps) {
  const [draft, setDraft] = useState<Filters>(value);
  const set = (field: keyof Filters) => (text: string) =>
    setDraft((old) => ({ ...old, [field]: text }));

  return (
    <Card className="p-4">
      <form
        className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          onApply({ ...draft, page: 1 });
        }}
      >
        <div>
          <Label htmlFor="filter-action">Action</Label>
          <select
            id="filter-action"
            className={selectClass}
            value={draft.action}
            onChange={(e) => set('action')(e.target.value)}
          >
            <option value="">Any action</option>
            {CHANGE_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {ACTION_LABELS[a]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="filter-version">Version</Label>
          <select
            id="filter-version"
            className={selectClass}
            value={draft.versionId}
            onChange={(e) => set('versionId')(e.target.value)}
          >
            <option value="">Any version</option>
            {versions.map((v) => (
              <option key={v.id} value={String(v.id)}>
                Version {v.versionNo} ({v.status.toLowerCase()})
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="filter-from">From</Label>
          <Input
            id="filter-from"
            type="date"
            value={draft.from}
            onChange={(e) => set('from')(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="filter-to">To</Label>
          <Input
            id="filter-to"
            type="date"
            value={draft.to}
            onChange={(e) => set('to')(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit">Apply</Button>
          <Button
            variant="ghost"
            onClick={() => {
              setDraft(EMPTY_FILTERS);
              onClear();
            }}
          >
            Clear
          </Button>
        </div>
      </form>
    </Card>
  );
}
