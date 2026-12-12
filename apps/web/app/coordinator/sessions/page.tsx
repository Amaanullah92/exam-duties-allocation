'use client';

// Sessions page: exam sessions grouped by date, each with its rooms and courses. The coordinator
// adds, edits and deletes sessions and their rooms. The API resolves the required invigilator
// count and refuses changes that would move existing duties; after each change the page reloads.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, CardContent, PageHeader } from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';
import {
  groupSessionsByDate,
  sessionTitle,
  type ExamSession,
  type Room,
  type SessionRoom,
} from '@/lib/masterdata';
import { pluralize } from '@/lib/plural';
import { formatDate } from '@/lib/time';
import { LoadError, LoadingLine, NoticeBanner, type Notice } from '../_masterdata/PageStatus';
import { SessionCard } from './_components/SessionCard';
import { SessionForm } from './_components/SessionForm';
import { SessionRoomForm } from './_components/SessionRoomForm';

/** Sessions with their rooms, plus every room for the add-room picker. */
type Loaded = { sessions: ExamSession[]; rooms: Room[] };

/** Which side panel is open: a session form, or a session room form inside one session. */
type Panel =
  | { kind: 'session'; session: ExamSession | null }
  | { kind: 'room'; session: ExamSession; sessionRoom: SessionRoom | null };

/** The coordinator's sessions and session rooms screen. */
export default function SessionsPage() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [sessions, rooms] = await Promise.all([
        apiFetch<ExamSession[]>('/sessions'),
        apiFetch<Room[]>('/rooms'),
      ]);
      setLoaded({ sessions, rooms });
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const days = useMemo(() => (loaded ? groupSessionsByDate(loaded.sessions) : []), [loaded]);
  const closePanel = useCallback(() => setPanel(null), []);

  function openPanel(next: Panel) {
    setNotice(null);
    setPanel(next);
  }

  async function afterSave(text: string) {
    setNotice({ tone: 'success', text });
    setPanel(null);
    await reload();
  }

  /** Runs a delete; a 409 (duties use it) shows the API's message as the page alert. */
  async function runDelete(key: string, path: string, successText: string) {
    setBusyKey(key);
    setNotice(null);
    try {
      await apiFetch(path, { method: 'DELETE' });
      setNotice({ tone: 'success', text: successText });
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusyKey(null);
    }
    await reload();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sessions"
        description="Exam time slots, the rooms used in each, and how many invigilators each room needs."
        actions={
          <Button onClick={() => openPanel({ kind: 'session', session: null })}>Add session</Button>
        }
      />

      {notice && <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />}
      {loadError && (
        <LoadError
          title="Could not load sessions"
          message={loadError}
          onRetry={() => void reload()}
        />
      )}
      {!loaded && !loadError && <LoadingLine text="Loading sessions…" />}

      {loaded && days.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-sm text-slate-500">
            No sessions yet. Press Add session to create the first one.
          </CardContent>
        </Card>
      )}

      {loaded &&
        days.map((day) => (
          <section key={day.date} aria-labelledby={`day-${day.date}`} className="space-y-3">
            <h2 id={`day-${day.date}`} className="text-sm font-semibold text-slate-700">
              {formatDate(day.date)}{' '}
              <span className="font-normal text-slate-500">
                · {pluralize(day.sessions.length, 'session', 'sessions')}
              </span>
            </h2>
            {day.sessions.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                busyKey={busyKey}
                onEdit={() => openPanel({ kind: 'session', session })}
                onDelete={() =>
                  void runDelete(
                    `session-${session.id}`,
                    `/sessions/${session.id}`,
                    `Deleted the session ${sessionTitle(session)}.`,
                  )
                }
                onAddRoom={() => openPanel({ kind: 'room', session, sessionRoom: null })}
                onEditRoom={(sessionRoom) => openPanel({ kind: 'room', session, sessionRoom })}
                onRemoveRoom={(sr) =>
                  void runDelete(
                    `room-${sr.id}`,
                    `/sessions/${session.id}/rooms/${sr.id}`,
                    `Removed ${sr.room.name} (${sr.courseCode}) from the session.`,
                  )
                }
              />
            ))}
          </section>
        ))}

      {panel?.kind === 'session' && (
        <SessionForm
          key={panel.session?.id ?? 'new'}
          session={panel.session}
          onSaved={(saved) =>
            void afterSave(
              panel.session
                ? `Saved the session ${sessionTitle(saved)}.`
                : `Added the session ${sessionTitle(saved)}. Now add its rooms.`,
            )
          }
          onClose={closePanel}
        />
      )}
      {panel?.kind === 'room' && loaded && (
        <SessionRoomForm
          key={`${panel.session.id}-${panel.sessionRoom?.id ?? 'new'}`}
          session={panel.session}
          sessionRoom={panel.sessionRoom}
          rooms={loaded.rooms}
          onSaved={(saved) =>
            void afterSave(
              `${panel.sessionRoom ? 'Saved' : 'Added'} ${saved.room.name} (${saved.courseCode}): needs ${saved.required}.`,
            )
          }
          onClose={closePanel}
        />
      )}
    </div>
  );
}
