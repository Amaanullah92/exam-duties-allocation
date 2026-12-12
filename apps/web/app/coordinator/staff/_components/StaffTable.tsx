'use client';

// Staff list table: one row per staff member with limits, status and row actions.
import {
  Badge,
  Button,
  Card,
  ConfirmButton,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import type { StaffMember } from '@/lib/masterdata';

type StaffTableProps = {
  staff: StaffMember[];
  busyId: number | null;
  onEdit: (member: StaffMember) => void;
  onUnavailability: (member: StaffMember) => void;
  onSetActive: (member: StaffMember, active: boolean) => void;
};

/** Draws the list. Deactivate and reactivate ask for confirmation before the page calls the API. */
export function StaffTable({
  staff,
  busyId,
  onEdit,
  onUnavailability,
  onSetActive,
}: StaffTableProps) {
  return (
    <Card>
      <Table>
        <THead>
          <tr>
            <TH>Code</TH>
            <TH>Name</TH>
            <TH>Email</TH>
            <TH>Limits</TH>
            <TH>Status</TH>
            <TH className="text-right">Actions</TH>
          </tr>
        </THead>
        <TBody>
          {staff.map((member) => (
            <TR key={member.id} className={member.active ? undefined : 'bg-slate-50/60'}>
              <TD className="font-medium whitespace-nowrap text-slate-900">{member.code}</TD>
              <TD>
                <p className="text-slate-900">{member.name}</p>
                <p className="text-xs text-slate-500">
                  {member.designation} · {member.department}
                </p>
              </TD>
              <TD className="max-w-[240px] truncate" title={member.email}>
                {member.email}
              </TD>
              <TD className="whitespace-nowrap">
                {member.maxDuties} total · {member.maxPerDay}/day
              </TD>
              <TD>
                <Badge tone={member.active ? 'success' : 'neutral'}>
                  {member.active ? 'Active' : 'Inactive'}
                </Badge>
              </TD>
              <TD>
                {/* One line of actions keeps every row the same short height. */}
                <div className="flex flex-nowrap justify-end gap-1.5 whitespace-nowrap">
                  <Button size="sm" variant="secondary" onClick={() => onEdit(member)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => onUnavailability(member)}>
                    Unavailability
                  </Button>
                  {member.active ? (
                    <ConfirmButton
                      label="Deactivate"
                      prompt={`Deactivate ${member.code}?`}
                      confirmLabel="Deactivate"
                      variant="ghost"
                      loading={busyId === member.id}
                      disabled={busyId !== null}
                      onConfirm={() => onSetActive(member, false)}
                    />
                  ) : (
                    <ConfirmButton
                      label="Reactivate"
                      prompt={`Reactivate ${member.code}?`}
                      confirmLabel="Reactivate"
                      variant="ghost"
                      loading={busyId === member.id}
                      disabled={busyId !== null}
                      onConfirm={() => onSetActive(member, true)}
                    />
                  )}
                </div>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
