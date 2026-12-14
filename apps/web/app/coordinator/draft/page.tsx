'use client';

// Draft roster page: generate the draft, see filled and open places, fix conflicts, and add,
// replace or remove people. Every rule is checked by the API; after any change the page
// reloads from the server so the screen always matches the database.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Spinner } from '@/components/ui';
import { ApiError, apiFetch, errorMessage } from '@/lib/api';
import {
  addBody,
  buildRosterGrid,
  candidatesPath,
  rosterSummary,
  slotOf,
  type AssignmentView,
  type DraftResponse,
  type GenerateResponse,
  type PanelTarget,
  type SessionResponse,
  type Slot,
  type StaffRef,
  type VacanciesResponse,
} from '@/lib/draft-roster';
import { pluralize } from '@/lib/plural';
import { violationReasons } from '@/lib/reasons';
import { formatDate, formatTimeRange } from '@/lib/time';
import { CandidatePanel, type Violation } from './_components/CandidatePanel';
import { ConflictsPanel } from './_components/ConflictsPanel';
import { DraftHeader } from './_components/DraftHeader';
import { EmptyState } from './_components/EmptyState';
import { RosterGrid } from './_components/RosterGrid';
import { SummaryCards } from './_components/SummaryCards';
import { WorkloadTable } from './_components/WorkloadTable';

/** Everything the page shows, loaded together so the parts never disagree. */
type Loaded = {
  sessions: SessionResponse[];
  draft: DraftResponse | null;
  vacancies: VacanciesResponse | null;
};

type Notice = { tone: 'success' | 'error'; text: string };

/** Loads sessions (structure), the draft (people) and, when there is a draft, its vacancies. */
async function loadAll(): Promise<Loaded> {
  const [sessions, draft] = await Promise.all([
    apiFetch<SessionResponse[]>('/sessions'),
    apiFetch<DraftResponse | null>('/rosters/draft'),
  ]);
  // Without a draft the vacancies route answers 409 NO_DRAFT, so it is not called.
  const vacancies = draft ? await apiFetch<VacanciesResponse>('/rosters/draft/vacancies') : null;
  return { sessions, draft, vacancies };
}

/** Panel heading for an assignment's slot, e.g. "Lab 1 · CSC-201 · Mon 11 Jan 2027 09:00–11:00". */
function titleOf(a: AssignmentView): string {
  const when = `${formatDate(a.session.date)} ${formatTimeRange(a.session.startMin, a.session.endMin)}`;
  return a.sessionRoom
    ? `${a.sessionRoom.room.name} · ${a.sessionRoom.courseCode} · ${when}`
    : `Standby · ${when}`;
}

/** One-line summary of a generate result. */
function generateNotice(result: GenerateResponse): string {
  const { created, kept, removed } = result.counts;
  const parts = [`Generate (${result.mode}) on version ${result.versionNo}: ${created} added`];
  if (result.mode === 'fill') parts.push(`${kept} kept`);
  else parts.push(`${removed} removed first`);
  const open = result.vacancies.length;
  const standby = result.standbyShortfalls.length;
  const tail =
    open + standby === 0
      ? 'Every place is filled.'
      : `${pluralize(open, 'seat', 'seats')} and ${pluralize(standby, 'standby position', 'standby positions')} could not be filled.`;
  return `${parts.join(', ')}. ${tail}`;
}

/** The coordinator's draft roster screen. */
export default function DraftRosterPage() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reviseMessage, setReviseMessage] = useState<string | null>(null);
  const [generating, setGenerating] = useState<'fill' | 'reset' | null>(null);
  const [removingId, setRemovingId] = useState<number | null>(null);

  const [panel, setPanel] = useState<PanelTarget | null>(null);
  const [assigningId, setAssigningId] = useState<number | null>(null);
  const [violation, setViolation] = useState<Violation | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  /** Reloads everything from the server. The old data stays on screen until the new data arrives. */
  const reload = useCallback(async () => {
    setRefreshing(true);
    try {
      setLoaded(await loadAll());
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const view = useMemo(() => {
    if (!loaded?.draft || !loaded.vacancies) return null;
    return {
      grid: buildRosterGrid(loaded.sessions, loaded.draft, loaded.vacancies),
      summary: rosterSummary(loaded.draft, loaded.vacancies),
    };
  }, [loaded]);

  async function generate(mode: 'fill' | 'reset') {
    setGenerating(mode);
    setNotice(null);
    try {
      const result = await apiFetch<GenerateResponse>('/rosters/draft/generate', {
        method: 'POST',
        body: { mode },
      });
      setReviseMessage(null);
      setNotice({ tone: 'success', text: generateNotice(result) });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'REVISE_FIRST') setReviseMessage(err.message);
      else setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setGenerating(null);
    }
    await reload();
  }

  async function remove(a: AssignmentView) {
    setRemovingId(a.id);
    setNotice(null);
    try {
      await apiFetch(`/rosters/draft/assignments/${a.id}`, { method: 'DELETE' });
      setNotice({ tone: 'success', text: `Removed ${a.staff.code} from ${titleOf(a)}.` });
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setRemovingId(null);
    }
    // Reload on failure too: a 404 or 409 means the screen was out of date.
    await reload();
  }

  function openPanel(target: PanelTarget) {
    setViolation(null);
    setPanelError(null);
    setPanel(target);
  }

  const closePanel = useCallback(() => setPanel(null), []);

  async function assign(staff: StaffRef) {
    if (!panel) return;
    setAssigningId(staff.id);
    setViolation(null);
    setPanelError(null);
    try {
      if (panel.replacing) {
        await apiFetch(`/rosters/draft/assignments/${panel.replacing.id}`, {
          method: 'PATCH',
          body: { staffId: staff.id },
        });
      } else {
        await apiFetch('/rosters/draft/assignments', {
          method: 'POST',
          body: addBody(panel.slot, staff.id),
        });
      }
      setNotice({ tone: 'success', text: `Assigned ${staff.code} to ${panel.slot.title}.` });
      setPanel(null);
      await reload();
    } catch (err) {
      const reasons = violationReasons(err);
      if (reasons.length > 0) {
        // V7: the server saved nothing, so the screen stays exactly as it is.
        setViolation({ staff, reasons });
      } else {
        setPanelError(errorMessage(err));
        // ROOM_FULL, NO_DRAFT, 404 and the like mean the screen is out of date.
        if (err instanceof ApiError && err.status >= 400 && err.status < 500) await reload();
      }
    } finally {
      setAssigningId(null);
    }
  }

  const draft = loaded?.draft ?? null;
  // A failed change followed by a failed reload gives the same message twice; the load error box shows it.
  const showNotice = !(notice?.tone === 'error' && notice.text === loadError);

  return (
    <div className="space-y-6">
      <DraftHeader
        version={draft?.version ?? null}
        generating={generating}
        onGenerate={generate}
        summary={view?.summary ?? null}
        onPublished={reload}
      />

      {showNotice && notice && (
        <Alert tone={notice.tone}>
          <div className="flex items-start justify-between gap-4">
            <span>{notice.text}</span>
            <button
              type="button"
              className="text-xs font-medium underline"
              onClick={() => setNotice(null)}
            >
              Dismiss
            </button>
          </div>
        </Alert>
      )}

      {loadError && (
        <Alert tone="error" title="Could not load the draft roster">
          <p>{loadError}</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => void reload()}>
            Try again
          </Button>
        </Alert>
      )}

      {!loaded && !loadError && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner className="size-4" /> Loading the draft roster…
        </p>
      )}

      {loaded && !draft && <EmptyState reviseMessage={reviseMessage} />}

      {draft && view && (
        <>
          {refreshing && (
            <p className="flex items-center gap-2 text-sm text-slate-500" aria-live="polite">
              <Spinner className="size-4" /> Refreshing…
            </p>
          )}
          <SummaryCards summary={view.summary} />

          {draft.conflicts.length > 0 && (
            <ConflictsPanel
              conflicts={draft.conflicts}
              removingId={removingId}
              onReplace={(a) => openPanel({ slot: slotOf(a, titleOf(a)), replacing: a })}
              onRemove={remove}
            />
          )}

          {view.grid.unplaced.length > 0 && (
            <Alert tone="warning" title="Some assignments are not in any current session room">
              {view.grid.unplaced.map((a) => `${a.staff.code} (${titleOf(a)})`).join(', ')}
            </Alert>
          )}

          <RosterGrid
            grid={view.grid}
            removingId={removingId}
            onOpenSlot={(slot: Slot) => openPanel({ slot, replacing: null })}
            onReplace={(a) => openPanel({ slot: slotOf(a, titleOf(a)), replacing: a })}
            onRemove={remove}
          />

          <WorkloadTable workload={draft.workload} />
        </>
      )}

      {panel && (
        <CandidatePanel
          // A new key per slot gives the panel a fresh candidate list.
          key={candidatesPath(panel)}
          target={panel}
          assigningId={assigningId}
          violation={violation}
          error={panelError}
          onAssign={assign}
          onClose={closePanel}
        />
      )}
    </div>
  );
}
