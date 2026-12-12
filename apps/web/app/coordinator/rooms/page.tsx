'use client';

// Rooms page: list rooms with their type and default required invigilators, and add, edit or
// delete them. The API validates everything; after each change the list reloads from the server.
import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmButton,
  PageHeader,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';
import { ROOM_TYPE_LABELS, type Room } from '@/lib/masterdata';
import { LoadError, LoadingLine, NoticeBanner, type Notice } from '../_masterdata/PageStatus';
import { RoomForm } from './_components/RoomForm';

/** What the side panel is doing: adding a new room or editing one. */
type Editing = { room: Room | null };

/** The coordinator's rooms screen. */
export default function RoomsPage() {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const reload = useCallback(async () => {
    try {
      setRooms(await apiFetch<Room[]>('/rooms'));
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const closePanel = useCallback(() => setEditing(null), []);

  async function onSaved(saved: Room) {
    setNotice({
      tone: 'success',
      text: editing?.room ? `Saved ${saved.name}.` : `Added ${saved.name}.`,
    });
    setEditing(null);
    await reload();
  }

  async function remove(room: Room) {
    setDeletingId(room.id);
    setNotice(null);
    try {
      await apiFetch(`/rooms/${room.id}`, { method: 'DELETE' });
      setNotice({ tone: 'success', text: `Deleted ${room.name}.` });
    } catch (err) {
      // A 409 says the room is used in sessions; the API's message names how many.
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setDeletingId(null);
    }
    await reload();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rooms"
        description="Exam rooms. The type sets the default number of invigilators: classroom 1, lab 2, syndicate 2."
        actions={
          <Button
            onClick={() => {
              setNotice(null);
              setEditing({ room: null });
            }}
          >
            Add room
          </Button>
        }
      />

      {notice && <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />}
      {loadError && (
        <LoadError title="Could not load rooms" message={loadError} onRetry={() => void reload()} />
      )}
      {!rooms && !loadError && <LoadingLine text="Loading rooms…" />}

      {rooms && rooms.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-sm text-slate-500">
            No rooms yet. Press Add room to create the first one.
          </CardContent>
        </Card>
      )}

      {rooms && rooms.length > 0 && (
        <Card>
          <Table>
            <THead>
              <tr>
                <TH>Name</TH>
                <TH>Type</TH>
                <TH>Capacity</TH>
                <TH>Default required</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {rooms.map((room) => (
                <TR key={room.id}>
                  <TD className="font-medium text-slate-900">{room.name}</TD>
                  <TD>
                    <Badge tone={room.type === 'CLASSROOM' ? 'neutral' : 'info'}>
                      {ROOM_TYPE_LABELS[room.type]}
                    </Badge>
                  </TD>
                  <TD>{room.capacity ?? '—'}</TD>
                  <TD>{room.defaultRequired}</TD>
                  <TD>
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setNotice(null);
                          setEditing({ room });
                        }}
                      >
                        Edit
                      </Button>
                      <ConfirmButton
                        label="Delete"
                        prompt={`Delete ${room.name}?`}
                        confirmLabel="Delete"
                        variant="ghost"
                        loading={deletingId === room.id}
                        disabled={deletingId !== null}
                        onConfirm={() => void remove(room)}
                      />
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}

      {editing && (
        <RoomForm
          key={editing.room?.id ?? 'new'}
          room={editing.room}
          onSaved={(saved) => void onSaved(saved)}
          onClose={closePanel}
        />
      )}
    </div>
  );
}
