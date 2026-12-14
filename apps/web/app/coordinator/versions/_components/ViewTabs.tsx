// The three roster view tabs on the version page: by staff, by date, by room.
import { cn } from '@/components/ui';
import { ROSTER_VIEWS, VIEW_LABELS, type RosterViewBy } from '@/lib/publishing';

type ViewTabsProps = { active: RosterViewBy; onChange: (by: RosterViewBy) => void };

/** A tab row; the panel below it should carry id "roster-view-panel". */
export function ViewTabs({ active, onChange }: ViewTabsProps) {
  return (
    <div role="tablist" aria-label="Roster view" className="flex gap-1 border-b border-slate-200">
      {ROSTER_VIEWS.map((by) => (
        <button
          key={by}
          type="button"
          role="tab"
          aria-selected={active === by}
          aria-controls="roster-view-panel"
          onClick={() => onChange(by)}
          className={cn(
            '-mb-px border-b-2 px-4 py-2 text-sm font-medium',
            active === by
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700',
          )}
        >
          {VIEW_LABELS[by]}
        </button>
      ))}
    </div>
  );
}
