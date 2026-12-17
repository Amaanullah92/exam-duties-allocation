// Room logic: list, create, update, and delete only when no session uses the room.
import { DEFAULT_REQUIRED } from '@exam-duties/engine';
import type { Room } from '../../generated/prisma/client';
import { conflict, notFound } from '../../core/errors';
import { prisma } from '../../core/prisma';
import { conflictIfDuplicate } from '../../core/db-errors';
import type { CreateRoomInput, UpdateRoomInput } from './rooms.schemas';

/** A room plus how many invigilators its type needs by default. */
export type RoomResponse = Room & { defaultRequired: number };

/** Lists all rooms by name. */
export async function listRooms(): Promise<RoomResponse[]> {
  const rooms = await prisma.room.findMany({ orderBy: { name: 'asc' } });
  return rooms.map(toRoomResponse);
}

/** Creates a room. 409 if the name is taken. */
export async function createRoom(input: CreateRoomInput): Promise<RoomResponse> {
  await assertNameFree(input.name);
  try {
    return toRoomResponse(await prisma.room.create({ data: input }));
  } catch (err) {
    throw conflictIfDuplicate(err, `A room named "${input.name}" already exists`);
  }
}

/** Updates a room. 404 if missing, 409 if the new name is taken. */
export async function updateRoom(id: number, changes: UpdateRoomInput): Promise<RoomResponse> {
  await findRoomOrThrow(id);
  if (changes.name !== undefined) {
    await assertNameFree(changes.name, id);
  }
  try {
    return toRoomResponse(await prisma.room.update({ where: { id }, data: changes }));
  } catch (err) {
    throw conflictIfDuplicate(err, `A room named "${changes.name}" already exists`);
  }
}

/** Deletes a room. 409 while any session still uses it, because those duties need the room. */
export async function deleteRoom(id: number): Promise<void> {
  const room = await findRoomOrThrow(id);
  const usedIn = await prisma.sessionRoom.count({ where: { roomId: id } });
  if (usedIn > 0) {
    throw conflict(
      `Room "${room.name}" is used in ${usedIn} session(s). Remove it from those sessions first.`,
    );
  }
  await prisma.room.delete({ where: { id } });
}

async function findRoomOrThrow(id: number): Promise<Room> {
  const room = await prisma.room.findUnique({ where: { id } });
  if (!room) {
    throw notFound(`Room ${id} not found`);
  }
  return room;
}

// exceptRoomId lets an update keep its own name.
async function assertNameFree(name: string, exceptRoomId?: number) {
  const existing = await prisma.room.findUnique({ where: { name } });
  if (existing && existing.id !== exceptRoomId) {
    throw conflict(`A room named "${name}" already exists`);
  }
}

function toRoomResponse(room: Room): RoomResponse {
  return { ...room, defaultRequired: DEFAULT_REQUIRED[room.type] };
}
