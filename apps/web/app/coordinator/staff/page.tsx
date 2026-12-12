'use client';

// Staff page: search and filter staff, add or edit them (with duty limits), deactivate or
// reactivate them, and open each one's unavailability editor. The API does the searching,
// filtering and validation; after each change the list reloads from the server.
import { useCallback, useEffect, useState } from 'react';
import { Button, Card, CardContent, Input, PageHeader } from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';
import { staffListPath, type ActiveFilter, type StaffMember } from '@/lib/masterdata';
import { pluralize } from '@/lib/plural';
import { selectClass } from '../_masterdata/fields';
import { LoadError, LoadingLine, NoticeBanner, type Notice } from '../_masterdata/PageStatus';
import { StaffForm } from './_components/StaffForm';
import { StaffTable } from './_components/StaffTable';
import { UnavailabilityPanel } from './_components/UnavailabilityPanel';

/** Which side panel is open: the add/edit form or one member's unavailability. */
type Panel =
  { kind: 'form'; member: StaffMember | null } | { kind: 'unavailability'; member: StaffMember };

/** The search the list was loaded with; the text box only applies when submitted. */
type Query = { search: string; filter: ActiveFilter };

/** The coordinator's staff screen. */
export default function StaffPage() {
  const [query, setQuery] = useState<Query>({ search: '', filter: 'all' });
  const [searchText, setSearchText] = useState('');
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setStaff(await apiFetch<StaffMember[]>(staffListPath(query.search, query.filter)));
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const closePanel = useCallback(() => setPanel(null), []);

  function openPanel(next: Panel) {
    setNotice(null);
    setPanel(next);
  }

  async function onSaved(saved: StaffMember, wasCreate: boolean) {
    setNotice({
      tone: 'success',
      text: wasCreate
        ? `Added ${saved.code} ${saved.name}. They can log in as ${saved.email}.`
        : `Saved ${saved.code} ${saved.name}.`,
    });
    setPanel(null);
    await reload();
  }

  async function setActive(member: StaffMember, active: boolean) {
    setBusyId(member.id);
    setNotice(null);
    try {
      await apiFetch(`/staff/${member.id}/${active ? 'reactivate' : 'deactivate'}`, {
        method: 'POST',
      });
      setNotice({
        tone: 'success',
        text: active
          ? `${member.code} is active again.`
          : `${member.code} is inactive: they cannot log in or be given duties.`,
      });
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
    await reload();
  }

  const filtered = query.search !== '' || query.filter !== 'all';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff"
        description="Invigilators, their duty limits and unavailability."
        actions={
          <Button onClick={() => openPanel({ kind: 'form', member: null })}>
            Add staff member
          </Button>
        }
      />

      <form
        className="flex flex-wrap items-end gap-3"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery((current) => ({ ...current, search: searchText.trim() }));
        }}
      >
        <div className="w-72">
          <label htmlFor="staff-search" className="sr-only">
            Search staff
          </label>
          <Input
            id="staff-search"
            type="search"
            placeholder="Search name, code or email"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary">
          Search
        </Button>
        <div className="w-40">
          <label htmlFor="staff-filter" className="sr-only">
            Status
          </label>
          <select
            id="staff-filter"
            className={selectClass}
            value={query.filter}
            onChange={(event) =>
              setQuery((current) => ({ ...current, filter: event.target.value as ActiveFilter }))
            }
          >
            <option value="all">All staff</option>
            <option value="active">Active only</option>
            <option value="inactive">Inactive only</option>
          </select>
        </div>
        {staff && (
          <p className="ml-auto text-sm text-slate-500" aria-live="polite">
            {loading ? 'Loading…' : pluralize(staff.length, 'staff member', 'staff members')}
          </p>
        )}
      </form>

      {notice && <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />}
      {loadError && (
        <LoadError title="Could not load staff" message={loadError} onRetry={() => void reload()} />
      )}
      {!staff && !loadError && <LoadingLine text="Loading staff…" />}

      {staff && staff.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-sm text-slate-500">
            {filtered
              ? 'No staff match this search and filter.'
              : 'No staff yet. Press Add staff member to create the first one.'}
          </CardContent>
        </Card>
      )}

      {staff && staff.length > 0 && (
        <StaffTable
          staff={staff}
          busyId={busyId}
          onEdit={(member) => openPanel({ kind: 'form', member })}
          onUnavailability={(member) => openPanel({ kind: 'unavailability', member })}
          onSetActive={(member, active) => void setActive(member, active)}
        />
      )}

      {panel?.kind === 'form' && (
        <StaffForm
          key={panel.member?.id ?? 'new'}
          member={panel.member}
          onSaved={(saved) => void onSaved(saved, panel.member === null)}
          onClose={closePanel}
        />
      )}
      {panel?.kind === 'unavailability' && (
        <UnavailabilityPanel key={panel.member.id} member={panel.member} onClose={closePanel} />
      )}
    </div>
  );
}
