// Request schemas for exam sessions and the rooms used in them.
import { z } from 'zod';
import {
  END_AFTER_START,
  bodyIdField,
  dateField,
  endMinField,
  pathIdField,
  startMinField,
} from '../../core/common.schemas';

const label = z
  .string({ error: 'Label must be text' })
  .trim()
  .max(100, 'Label must be at most 100 characters')
  .nullable()
  .optional();

// 0 is allowed: some slots may need no one on call.
const standbyCount = z
  .number({ error: 'Standby count must be a number' })
  .int('Standby count must be a whole number')
  .min(0, 'Standby count cannot be negative')
  .max(20, 'Standby count must be at most 20');

/** POST /sessions body. */
export const createSessionSchema = z
  .object({
    date: dateField,
    startMin: startMinField,
    endMin: endMinField,
    label,
    standbyCount: standbyCount.default(1),
  })
  .refine((s) => s.endMin > s.startMin, { message: END_AFTER_START, path: ['endMin'] });

/** PATCH /sessions/:id body: any subset. The time range is checked in the service after merging. */
export const updateSessionSchema = z
  .object({ date: dateField, startMin: startMinField, endMin: endMinField, label, standbyCount })
  .partial();

/** GET /sessions query: optional date filter. */
export const listSessionsQuerySchema = z.object({ date: dateField.optional() });

const sessionRoomFields = {
  roomId: bodyIdField('Room id'),
  courseCode: z
    .string({ error: 'Course code is required' })
    .trim()
    .min(1, 'Course code is required')
    .max(20, 'Course code must be at most 20 characters')
    .toUpperCase(),
  courseTitle: z
    .string({ error: 'Course title is required' })
    .trim()
    .min(1, 'Course title is required')
    .max(150, 'Course title must be at most 150 characters'),
  // null removes the override, so the room type default applies again.
  requiredOverride: z
    .number({ error: 'Required invigilators must be a number' })
    .int('Required invigilators must be a whole number')
    .min(1, 'Required invigilators must be at least 1')
    .max(10, 'Required invigilators must be at most 10')
    .nullable()
    .optional(),
};

/** POST /sessions/:id/rooms body. */
export const createSessionRoomSchema = z.object(sessionRoomFields);

/** PATCH /sessions/:id/rooms/:sessionRoomId body: any subset. */
export const updateSessionRoomSchema = z.object(sessionRoomFields).partial();

/** Params for /sessions/:id/rooms/:sessionRoomId. */
export const sessionRoomParams = z.object({ id: pathIdField, sessionRoomId: pathIdField });

/** Parsed POST /sessions body. */
export type CreateSessionInput = z.infer<typeof createSessionSchema>;
/** Parsed PATCH /sessions/:id body. */
export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;
/** Parsed GET /sessions query. */
export type ListSessionsQuery = z.infer<typeof listSessionsQuerySchema>;
/** Parsed POST /sessions/:id/rooms body. */
export type CreateSessionRoomInput = z.infer<typeof createSessionRoomSchema>;
/** Parsed PATCH /sessions/:id/rooms/:sessionRoomId body. */
export type UpdateSessionRoomInput = z.infer<typeof updateSessionRoomSchema>;
/** Parsed session room params. */
export type SessionRoomParams = z.infer<typeof sessionRoomParams>;
