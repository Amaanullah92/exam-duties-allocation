// Request schemas for rooms.
import { z } from 'zod';
import { RoomType } from '../../generated/prisma/enums';

const roomFields = {
  name: z
    .string({ error: 'Room name is required' })
    .trim()
    .min(1, 'Room name is required')
    .max(50, 'Room name must be at most 50 characters'),
  // Built from the Prisma enum, so the API and the database always accept the same types.
  type: z.enum(RoomType, { error: 'Type must be CLASSROOM, LAB or SYNDICATE' }),
  // null clears the capacity.
  capacity: z
    .number({ error: 'Capacity must be a number' })
    .int('Capacity must be a whole number')
    .positive('Capacity must be at least 1')
    .nullable()
    .optional(),
};

/** POST /rooms body. */
export const createRoomSchema = z.object(roomFields);

/** PATCH /rooms/:id body: any subset of the fields. */
export const updateRoomSchema = z.object(roomFields).partial();

/** Parsed POST /rooms body. */
export type CreateRoomInput = z.infer<typeof createRoomSchema>;
/** Parsed PATCH /rooms/:id body. */
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
