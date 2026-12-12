// A list of the engine's reasons in plain words, used by conflicts and the candidate panel.
import { cn } from '@/components/ui';
import { reasonLabel, type Reason } from '@/lib/reasons';

/** Every reason on its own line: the label in bold, then the engine's message. */
export function ReasonList({ reasons, className }: { reasons: Reason[]; className?: string }) {
  return (
    <ul className={cn('space-y-0.5 text-sm', className)}>
      {reasons.map((reason, i) => (
        <li key={`${reason.code}-${i}`}>
          <span className="font-medium">{reasonLabel(reason.code)}:</span> {reason.message}
        </li>
      ))}
    </ul>
  );
}
