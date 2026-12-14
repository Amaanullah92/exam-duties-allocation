// The open seats and open standby positions of one version, read only.
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import type { VacanciesResponse } from '@/lib/draft-roster';
import { pluralize } from '@/lib/plural';
import { formatSession } from '@/lib/publishing';

/** Each room with open seats and each session with open standby positions, or "No vacancies". */
export function VersionVacancies({ vacancies }: { vacancies: VacanciesResponse }) {
  const openSeats = vacancies.seats.reduce((n, s) => n + s.openSeatNos.length, 0);
  const openStandby = vacancies.standby.reduce((n, s) => n + s.openPositionNos.length, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Vacancies{' '}
          <Badge tone={openSeats + openStandby > 0 ? 'warning' : 'success'}>
            {openSeats + openStandby}
          </Badge>
        </CardTitle>
        <p className="text-sm text-slate-500">
          Worked out from this version&apos;s assignments and the current sessions and rooms.
        </p>
      </CardHeader>
      {openSeats + openStandby === 0 ? (
        <CardContent className="text-sm text-slate-600">
          No vacancies: every seat and standby position is filled.
        </CardContent>
      ) : (
        <Table>
          <THead>
            <tr>
              <TH>Date and time</TH>
              <TH>Place</TH>
              <TH>Open</TH>
            </tr>
          </THead>
          <TBody>
            {vacancies.seats.map((s) => (
              <TR key={`seat-${s.sessionRoom.id}`}>
                <TD className="whitespace-nowrap">{formatSession(s.session)}</TD>
                <TD>
                  {s.sessionRoom.room.name}
                  <span className="text-slate-500"> · {s.sessionRoom.courseCode}</span>
                </TD>
                <TD>
                  {pluralize(s.openSeatNos.length, 'seat', 'seats')} of {s.required} (seat{' '}
                  {s.openSeatNos.join(', ')})
                </TD>
              </TR>
            ))}
            {vacancies.standby.map((s) => (
              <TR key={`standby-${s.session.id}`}>
                <TD className="whitespace-nowrap">{formatSession(s.session)}</TD>
                <TD>
                  <Badge tone="info">Standby</Badge>
                </TD>
                <TD>
                  {pluralize(s.openPositionNos.length, 'position', 'positions')} of {s.standbyCount}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
