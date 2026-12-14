// A short list of people (code and name), used in the date and room views.
import type { StaffRef } from '@/lib/draft-roster';

/** Each person on their own line as "T-001 Dr. Ayesha Siddiqui"; a dash when there is nobody. */
export function StaffRefList({ staff }: { staff: StaffRef[] }) {
  if (staff.length === 0) return <span className="text-slate-400">—</span>;
  return (
    <ul className="space-y-0.5">
      {staff.map((s) => (
        <li key={s.id}>
          <span className="font-mono text-xs text-slate-500">{s.code}</span>{' '}
          <span className="text-slate-900">{s.name}</span>
        </li>
      ))}
    </ul>
  );
}
