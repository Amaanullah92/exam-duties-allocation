// Four number cards at the top of the draft: assigned seats, open seats, open standby, conflicts.
import { Card, cn } from '@/components/ui';
import type { RosterSummary } from '@/lib/draft-roster';

/** The draft's headline numbers; a non-zero open or conflict count is highlighted. */
export function SummaryCards({ summary }: { summary: RosterSummary }) {
  const cards = [
    { label: 'Assigned seats', value: summary.assignedSeats, alert: false },
    { label: 'Open seats', value: summary.openSeats, alert: summary.openSeats > 0 },
    { label: 'Open standby positions', value: summary.openStandby, alert: summary.openStandby > 0 },
    { label: 'Conflicts', value: summary.conflicts, alert: summary.conflicts > 0 },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.label} className="px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{card.label}</p>
          <p
            className={cn(
              'mt-1 text-2xl font-semibold',
              card.alert ? 'text-amber-700' : 'text-slate-900',
            )}
          >
            {card.value}
          </p>
        </Card>
      ))}
    </div>
  );
}
