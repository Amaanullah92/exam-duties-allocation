// Request schemas for unavailability. Three input modes, all saved as date + startMin + endMin.
import { z } from 'zod';
import {
  END_AFTER_START,
  bodyIdField,
  dateField,
  endMinField,
  pathIdField,
  startMinField,
} from '../../core/common.schemas';

const note = z.string().trim().max(200, 'Note must be at most 200 characters').optional();

const wholeDay = z.object({
  mode: z.literal('WHOLE_DAY'),
  date: dateField,
  note,
});

const sessions = z.object({
  mode: z.literal('SESSIONS'),
  sessionIds: z
    .array(bodyIdField('Session id'), { error: 'sessionIds must be a list of session ids' })
    .min(1, 'Pick at least one session')
    .max(50, 'Pick at most 50 sessions at once')
    .refine((ids) => new Set(ids).size === ids.length, 'Each session can be picked only once'),
  note,
});

const range = z
  .object({
    mode: z.literal('RANGE'),
    date: dateField,
    startMin: startMinField,
    endMin: endMinField,
    note,
  })
  .refine((r) => r.endMin > r.startMin, { message: END_AFTER_START, path: ['endMin'] });

/** POST /staff/:id/unavailability body. The mode field picks which shape is expected. */
export const addUnavailabilitySchema = z.discriminatedUnion('mode', [wholeDay, sessions, range], {
  error: 'mode must be WHOLE_DAY, SESSIONS or RANGE',
});

/** Params for DELETE /staff/:id/unavailability/:unavailabilityId. */
export const unavailabilityParams = z.object({
  id: pathIdField,
  unavailabilityId: pathIdField,
});

/** Parsed unavailability body. */
export type AddUnavailabilityInput = z.infer<typeof addUnavailabilitySchema>;
/** Parsed delete params. */
export type UnavailabilityParams = z.infer<typeof unavailabilityParams>;
