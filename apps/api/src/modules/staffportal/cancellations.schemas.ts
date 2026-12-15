// zod schemas for cancellation requests: the staff request, the coordinator's approve and reject,
// and the list filter.
import { z } from 'zod';

const idField = z.number({ error: 'Choose a duty' }).int().positive();

/** POST /api/me/cancellations: which own duty, and why. */
export const createCancellationSchema = z.object({
  assignmentId: idField,
  reason: z
    .string({ error: 'Reason is required' })
    .trim()
    .min(1, 'Reason is required')
    .max(500, 'Keep the reason under 500 characters'),
});
export type CreateCancellationInput = z.infer<typeof createCancellationSchema>;

/** POST /api/cancellations/:id/approve: the replacement, or null to leave the seat vacant. */
export const approveCancellationSchema = z.object({
  // Required on purpose, so "leave vacant" is always an explicit choice.
  replacementStaffId: z
    .number({ error: 'Choose a replacement or null to leave the seat vacant' })
    .int()
    .positive()
    .nullable(),
});
export type ApproveCancellationInput = z.infer<typeof approveCancellationSchema>;

/** POST /api/cancellations/:id/reject: an optional note for the staff member. */
export const rejectCancellationSchema = z.object({
  note: z.string().trim().max(500, 'Keep the note under 500 characters').optional(),
});
export type RejectCancellationInput = z.infer<typeof rejectCancellationSchema>;

/** GET /api/cancellations?status=: filter by status; all requests when left out. */
export const cancellationListQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
});
export type CancellationListQuery = z.infer<typeof cancellationListQuerySchema>;
