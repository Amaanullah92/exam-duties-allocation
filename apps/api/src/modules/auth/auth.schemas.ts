// Request schemas for the auth module.
import { z } from 'zod';

/** Login body: email is trimmed and lower-cased so "T001@ExamDuties.local " still matches. */
export const loginSchema = z.object({
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .pipe(z.email('Enter a valid email address')),
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required'),
});

/** The parsed login body that reaches the route handler. */
export type LoginInput = z.infer<typeof loginSchema>;
