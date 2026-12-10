// zod schemas for the draft roster routes: generate mode, add/replace bodies and the candidates query.
import { z } from 'zod';
import { bodyIdField, pathIdField } from '../masterdata/common.schemas';

/** POST /generate: "fill" keeps existing assignments, "reset" removes them first. */
export const generateSchema = z.object({
  mode: z.enum(['fill', 'reset'], { error: 'Mode must be "fill" or "reset"' }),
});
export type GenerateInput = z.infer<typeof generateSchema>;

const KIND_ERROR = 'Kind must be PRIMARY or STANDBY';

/** POST /assignments: a room seat (PRIMARY) or a session standby position (STANDBY). */
export const addAssignmentSchema = z.discriminatedUnion(
  'kind',
  [
    z.object({
      kind: z.literal('PRIMARY'),
      sessionRoomId: bodyIdField('Session room id'),
      staffId: bodyIdField('Staff id'),
    }),
    z.object({
      kind: z.literal('STANDBY'),
      sessionId: bodyIdField('Session id'),
      staffId: bodyIdField('Staff id'),
    }),
  ],
  { error: KIND_ERROR },
);
export type AddAssignmentInput = z.infer<typeof addAssignmentSchema>;

/** PATCH /assignments/:id: the staff member who takes over the assignment. */
export const replaceAssignmentSchema = z.object({ staffId: bodyIdField('Staff id') });
export type ReplaceAssignmentInput = z.infer<typeof replaceAssignmentSchema>;

/** GET /candidates: the slot to fill, and optionally the assignment being replaced. */
export const candidatesQuerySchema = z.discriminatedUnion(
  'kind',
  [
    z.object({
      kind: z.literal('PRIMARY'),
      sessionRoomId: pathIdField,
      replacingAssignmentId: pathIdField.optional(),
    }),
    z.object({
      kind: z.literal('STANDBY'),
      sessionId: pathIdField,
      replacingAssignmentId: pathIdField.optional(),
    }),
  ],
  { error: KIND_ERROR },
);
export type CandidatesQuery = z.infer<typeof candidatesQuerySchema>;
