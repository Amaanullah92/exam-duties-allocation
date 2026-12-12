'use client';

// My duties: the logged-in staff member's duties in the current published roster, with their
// duty count and hours. Reloads by itself when a new version changes their duties.
import { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Card,
  CardContent,
  PageHeader,
  Spinner,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';
import {
  dutyCourse,
  dutyKindLabel,
  dutyPlace,
  localDateAndTime,
  type MyDutiesResponse,
} from '@/lib/my-duties';
import { formatDate, formatHours, formatTimeRange } from '@/lib/time';
import { useStaffLive } from './_components/StaffLiveProvider';

/** The staff member's own published duties. */
export default function MyDutiesPage() {
  const { revision } = useStaffLive();
  const [data, setData] = useState<MyDutiesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<MyDutiesResponse>('/me/duties')
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((err) => active && setError(errorMessage(err)));
    // Ignore an answer that arrives after the page was left or a newer load started.
    return () => {
      active = false;
    };
  }, [revision]);

  return (
    <>
      <PageHeader
        title="My duties"
        description={
          data?.version
            ? versionLine(data.version)
            : 'Your published invigilation and standby duties.'
        }
      />
      {error && <Alert tone="error">{error}</Alert>}
      {!data && !error && (
        <div className="flex justify-center py-16 text-indigo-600" aria-label="Loading">
          <Spinner className="size-6" />
        </div>
      )}
      {data && <DutiesContent data={data} />}
    </>
  );
}

/** "Roster version 2, published Sat 12 Dec 2026 at 10:30". */
function versionLine(version: NonNullable<MyDutiesResponse['version']>): string {
  if (!version.publishedAt) return `Roster version ${version.versionNo}`;
  const { date, time } = localDateAndTime(version.publishedAt);
  return `Roster version ${version.versionNo}, published ${formatDate(date)} at ${time}`;
}

/** Totals and the duty table, or the empty state with the API's message. */
function DutiesContent({ data }: { data: MyDutiesResponse }) {
  if (data.duties.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center">
          <p className="font-medium text-slate-900">{data.message ?? 'No duties.'}</p>
          <p className="mt-1 text-sm text-slate-500">
            When the coordinator publishes a roster with your duties, they appear here.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-3">
        <TotalCard label="Duties" value={String(data.totals.duties)} />
        <TotalCard label="Hours" value={formatHours(data.totals.hours)} />
        <TotalCard label="Standby" value={String(data.totals.standby)} />
      </div>
      <p className="text-xs text-slate-500">
        Standby is not counted in duties or hours until it is activated.
      </p>
      <Table>
        <THead>
          <TR>
            <TH>Date</TH>
            <TH>Time</TH>
            <TH>Room</TH>
            <TH>Course</TH>
            <TH>Type</TH>
          </TR>
        </THead>
        <TBody>
          {data.duties.map((duty) => (
            <TR key={duty.assignmentId}>
              <TD className="whitespace-nowrap">{formatDate(duty.date)}</TD>
              <TD className="whitespace-nowrap">{formatTimeRange(duty.startMin, duty.endMin)}</TD>
              <TD className={duty.room ? undefined : 'text-slate-500 italic'}>{dutyPlace(duty)}</TD>
              <TD>{dutyCourse(duty)}</TD>
              <TD>
                <Badge tone={duty.kind === 'PRIMARY' ? 'primary' : 'warning'}>
                  {dutyKindLabel(duty.kind)}
                </Badge>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </div>
  );
}

/** One headline number. */
function TotalCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="px-4 py-3">
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
    </Card>
  );
}
