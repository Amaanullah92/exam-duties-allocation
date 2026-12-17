// Exam session and session room logic. A session is one time slot; a session room is one
// room used in that slot, with its course and how many invigilators it needs.
import { requiredFor } from '@exam-duties/engine';
import type { Prisma, Room } from '../../generated/prisma/client';
import { badRequest, conflict, notFound } from '../../core/errors';
import { prisma } from '../../core/prisma';
import { assertEndAfterStart } from '../../core/common.schemas';
import { conflictIfDuplicate } from '../../core/db-errors';
import type {
  CreateSessionInput,
  CreateSessionRoomInput,
  ListSessionsQuery,
  UpdateSessionInput,
  UpdateSessionRoomInput,
} from './sessions.schemas';

const withRoom = { room: true } satisfies Prisma.SessionRoomInclude;

const withSessionRooms = {
  sessionRooms: { include: withRoom, orderBy: { room: { name: 'asc' } } },
} satisfies Prisma.ExamSessionInclude;

type SessionRoomRow = Prisma.SessionRoomGetPayload<{ include: typeof withRoom }>;
type SessionRow = Prisma.ExamSessionGetPayload<{ include: typeof withSessionRooms }>;

/** A session room with its room and the resolved number of invigilators it needs. */
export type SessionRoomResponse = {
  id: number;
  sessionId: number;
  roomId: number;
  courseCode: string;
  courseTitle: string;
  requiredOverride: number | null;
  required: number;
  room: Pick<Room, 'id' | 'name' | 'type'>;
};

/** A session with its session rooms. */
export type SessionResponse = {
  id: number;
  date: string;
  startMin: number;
  endMin: number;
  label: string | null;
  standbyCount: number;
  sessionRooms: SessionRoomResponse[];
};

type TimeSlot = { date: string; startMin: number; endMin: number };

const SLOT_TAKEN = 'A session with this date, start time and end time already exists';
const ROOM_ALREADY_IN_SESSION = 'This room is already used in this session';

// ---------- Sessions ----------

/** Lists sessions in time order, each with its rooms. Optional date filter. */
export async function listSessions(query: ListSessionsQuery): Promise<SessionResponse[]> {
  const sessions = await prisma.examSession.findMany({
    where: query.date ? { date: query.date } : {},
    include: withSessionRooms,
    orderBy: [{ date: 'asc' }, { startMin: 'asc' }],
  });
  return sessions.map(toSessionResponse);
}

/** Returns one session with its rooms, or 404. */
export async function getSession(id: number): Promise<SessionResponse> {
  return toSessionResponse(await findSessionOrThrow(id));
}

/** Creates a session. 409 if the same date and times already exist. */
export async function createSession(input: CreateSessionInput): Promise<SessionResponse> {
  await assertSlotFree(input);
  try {
    const session = await prisma.examSession.create({ data: input, include: withSessionRooms });
    return toSessionResponse(session);
  } catch (err) {
    throw conflictIfDuplicate(err, SLOT_TAKEN);
  }
}

/**
 * Updates a session. Date and time cannot change once any roster has duties in it,
 * because that would silently move people's duties. Label and standby count can always change.
 */
export async function updateSession(
  id: number,
  changes: UpdateSessionInput,
): Promise<SessionResponse> {
  const current = await findSessionOrThrow(id);
  const slot: TimeSlot = {
    date: changes.date ?? current.date,
    startMin: changes.startMin ?? current.startMin,
    endMin: changes.endMin ?? current.endMin,
  };
  assertEndAfterStart(slot.startMin, slot.endMin);

  if (!sameSlot(slot, current)) {
    await assertSessionHasNoDuties(id, 'The date and time of this session cannot change');
    await assertSlotFree(slot, id);
  }
  try {
    const session = await prisma.examSession.update({
      where: { id },
      data: changes,
      include: withSessionRooms,
    });
    return toSessionResponse(session);
  } catch (err) {
    throw conflictIfDuplicate(err, SLOT_TAKEN);
  }
}

/** Deletes a session and its rooms together. 409 if any roster has duties in it. */
export async function deleteSession(id: number): Promise<void> {
  await findSessionOrThrow(id);
  await assertSessionHasNoDuties(id, 'This session cannot be deleted');
  // Session rooms point at the session, so they go first, in the same transaction.
  await prisma.$transaction([
    prisma.sessionRoom.deleteMany({ where: { sessionId: id } }),
    prisma.examSession.delete({ where: { id } }),
  ]);
}

// ---------- Session rooms ----------

/** Lists the rooms of one session. */
export async function listSessionRooms(sessionId: number): Promise<SessionRoomResponse[]> {
  return (await findSessionOrThrow(sessionId)).sessionRooms.map(toSessionRoomResponse);
}

/** Adds a room to a session. 404 session, 400 unknown room, 409 room already in the session. */
export async function addSessionRoom(
  sessionId: number,
  input: CreateSessionRoomInput,
): Promise<SessionRoomResponse> {
  await findSessionOrThrow(sessionId);
  await assertRoomExists(input.roomId);
  await assertRoomFreeInSession(sessionId, input.roomId);
  try {
    const row = await prisma.sessionRoom.create({
      data: { ...input, sessionId },
      include: withRoom,
    });
    return toSessionRoomResponse(row);
  } catch (err) {
    throw conflictIfDuplicate(err, ROOM_ALREADY_IN_SESSION);
  }
}

/** Updates a session room, including moving it to another room. */
export async function updateSessionRoom(
  sessionId: number,
  sessionRoomId: number,
  changes: UpdateSessionRoomInput,
): Promise<SessionRoomResponse> {
  const current = await findSessionRoomOrThrow(sessionId, sessionRoomId);
  if (changes.roomId !== undefined && changes.roomId !== current.roomId) {
    await assertRoomExists(changes.roomId);
    await assertRoomFreeInSession(sessionId, changes.roomId);
  }
  try {
    const row = await prisma.sessionRoom.update({
      where: { id: sessionRoomId },
      data: changes,
      include: withRoom,
    });
    return toSessionRoomResponse(row);
  } catch (err) {
    throw conflictIfDuplicate(err, ROOM_ALREADY_IN_SESSION);
  }
}

/** Removes a room from a session. 409 if any roster has duties in that room. */
export async function deleteSessionRoom(sessionId: number, sessionRoomId: number): Promise<void> {
  await findSessionRoomOrThrow(sessionId, sessionRoomId);
  const duties = await prisma.assignment.count({ where: { sessionRoomId } });
  if (duties > 0) {
    throw conflict(
      `This room cannot be removed from the session: ${duties} duty assignment(s) in roster versions use it`,
    );
  }
  await prisma.sessionRoom.delete({ where: { id: sessionRoomId } });
}

// ---------- Helpers ----------

async function findSessionOrThrow(id: number): Promise<SessionRow> {
  const session = await prisma.examSession.findUnique({ where: { id }, include: withSessionRooms });
  if (!session) {
    throw notFound(`Session ${id} not found`);
  }
  return session;
}

// Looks the session room up by both ids, so a room from another session counts as not found.
async function findSessionRoomOrThrow(sessionId: number, sessionRoomId: number) {
  const row = await prisma.sessionRoom.findFirst({ where: { id: sessionRoomId, sessionId } });
  if (!row) {
    throw notFound(`Session room ${sessionRoomId} not found in session ${sessionId}`);
  }
  return row;
}

// 400, not 404: the URL is fine, but the body points at a room that does not exist.
async function assertRoomExists(roomId: number) {
  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) {
    throw badRequest(`Room ${roomId} does not exist`);
  }
}

async function assertRoomFreeInSession(sessionId: number, roomId: number) {
  const existing = await prisma.sessionRoom.findUnique({
    where: { sessionId_roomId: { sessionId, roomId } },
  });
  if (existing) {
    throw conflict(ROOM_ALREADY_IN_SESSION);
  }
}

// exceptSessionId lets an update keep its own slot.
async function assertSlotFree(slot: TimeSlot, exceptSessionId?: number) {
  const existing = await prisma.examSession.findUnique({
    where: {
      date_startMin_endMin: { date: slot.date, startMin: slot.startMin, endMin: slot.endMin },
    },
  });
  if (existing && existing.id !== exceptSessionId) {
    throw conflict(SLOT_TAKEN);
  }
}

// Counts duties in every roster version, draft and published, because published ones never change.
async function assertSessionHasNoDuties(sessionId: number, action: string) {
  const duties = await prisma.assignment.count({ where: { sessionId } });
  if (duties > 0) {
    throw conflict(`${action}: ${duties} duty assignment(s) in roster versions use it`);
  }
}

function sameSlot(a: TimeSlot, b: TimeSlot): boolean {
  return a.date === b.date && a.startMin === b.startMin && a.endMin === b.endMin;
}

function toSessionResponse(session: SessionRow): SessionResponse {
  return {
    id: session.id,
    date: session.date,
    startMin: session.startMin,
    endMin: session.endMin,
    label: session.label,
    standbyCount: session.standbyCount,
    sessionRooms: session.sessionRooms.map(toSessionRoomResponse),
  };
}

function toSessionRoomResponse(row: SessionRoomRow): SessionRoomResponse {
  return {
    id: row.id,
    sessionId: row.sessionId,
    roomId: row.roomId,
    courseCode: row.courseCode,
    courseTitle: row.courseTitle,
    requiredOverride: row.requiredOverride,
    required: requiredFor(row.requiredOverride, row.room.type),
    room: { id: row.room.id, name: row.room.name, type: row.room.type },
  };
}
