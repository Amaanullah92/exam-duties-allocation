// Dashboard roster section: latest published version, draft status, and the open places of the
// draft (live) or, without a draft, of the latest published version (from its snapshot).
import Link from 'next/link';
import { Alert, Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui';
import { placesSourceText, seatMismatch, type OpenPlaces, type RosterState } from '@/lib/dashboard';
import { pluralize } from '@/lib/plural';
import { formatTimestamp } from '@/lib/publishing';
import { Tile } from './Tile';

const linkClass = 'font-medium text-indigo-700 hover:text-indigo-900 hover:underline';

type RosterSectionProps = {
  state: RosterState;
  places: OpenPlaces | null;
  /** Seats the sessions require now, for the mismatch check; null until sessions load. */
  requiredSeats: number | null;
};

/** Version status card plus the four open place tiles. */
export function RosterSection({ state, places, requiredSeats }: RosterSectionProps) {
  const mismatch = places && requiredSeats !== null ? seatMismatch(places, requiredSeats) : null;
  return (
    <section className="space-y-3" aria-labelledby="roster-heading">
      <Card>
        <CardHeader>
          <CardTitle id="roster-heading">Roster</CardTitle>
          <Link href="/coordinator/versions" className={`text-sm ${linkClass}`}>
            All versions
          </Link>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
          <PublishedStatus state={state} />
          <DraftStatus state={state} />
        </CardContent>
      </Card>

      {places && (
        <>
          <h3 className="text-sm font-medium text-slate-700">{placesSourceText(places)}</h3>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Assigned seats" value={places.assignedSeats} />
            <Tile
              label="Open seats"
              value={places.openSeats}
              attention={places.openSeats > 0}
              note={places.openSeats > 0 ? 'Not filled; see vacancies' : 'Every seat filled'}
            />
            <Tile
              label="Open standby"
              value={places.openStandby}
              attention={places.openStandby > 0}
              note={
                places.openStandby > 0 ? 'Standby positions not filled' : 'Every position filled'
              }
            />
            <Tile
              label="Conflicts"
              value={places.conflicts}
              attention={(places.conflicts ?? 0) > 0}
              note={conflictNote(places)}
              href={places.conflicts ? '/coordinator/draft#conflicts' : undefined}
              linkText="Fix on the draft"
            />
          </div>
        </>
      )}

      {mismatch && (
        <Alert tone="warning" title="Seat counts do not match">
          {mismatch}
        </Alert>
      )}
    </section>
  );
}

/** Words under the conflicts number; a published version is never counted (publish refuses them). */
function conflictNote(places: OpenPlaces): string {
  if (places.conflicts === null) return 'Checked at publish; a published version has none';
  if (places.conflicts === 0) return 'No row breaks a rule';
  return `${pluralize(places.conflicts, 'row breaks', 'rows break')} a rule; publish is blocked`;
}

/** The newest published version with when and by whom, or that nothing is published. */
function PublishedStatus({ state }: { state: RosterState }) {
  const v = state.latestPublished;
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Published</p>
      {v ? (
        <p className="mt-1 text-slate-900">
          <Link href={`/coordinator/versions/${v.id}`} className={linkClass}>
            Version {v.versionNo}
          </Link>{' '}
          <Badge tone="success">Published</Badge>
          <span className="mt-0.5 block text-slate-500">
            {v.publishedAt ? formatTimestamp(v.publishedAt) : 'Time not recorded'}
            {v.publishedBy ? ` by ${v.publishedBy.name}` : ''}
          </span>
        </p>
      ) : (
        <p className="mt-1 text-slate-500">Nothing published yet.</p>
      )}
    </div>
  );
}

/** Whether a draft is open, with the next step when there is none. */
function DraftStatus({ state }: { state: RosterState }) {
  const d = state.draft;
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Draft</p>
      {d ? (
        <p className="mt-1 text-slate-900">
          <Link href="/coordinator/draft" className={linkClass}>
            Version {d.versionNo}
          </Link>{' '}
          <Badge tone="warning">Draft, not published</Badge>
          <span className="mt-0.5 block text-slate-500">
            Started {formatTimestamp(d.createdAt)}
          </span>
        </p>
      ) : (
        <p className="mt-1 text-slate-500">
          {state.latestPublished ? (
            <>
              No draft. To change the roster, use Revise on the{' '}
              <Link href="/coordinator/versions" className={linkClass}>
                Versions
              </Link>{' '}
              page.
            </>
          ) : (
            <>
              No draft yet. Generate one on the{' '}
              <Link href="/coordinator/draft" className={linkClass}>
                Draft roster
              </Link>{' '}
              page.
            </>
          )}
        </p>
      )}
    </div>
  );
}
