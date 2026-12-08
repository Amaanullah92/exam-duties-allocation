// Request schemas for staff: list filters, create and update.
import { z } from 'zod';

/** Message for the rule that the daily limit cannot be above the total limit. */
export const PER_DAY_ABOVE_TOTAL = 'Max duties per day cannot be more than max duties in total';

const requiredText = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`);

const dutyLimit = (label: string) =>
  z
    .number({ error: `${label} must be a number` })
    .int(`${label} must be a whole number`)
    .positive(`${label} must be at least 1`);

const staffFields = {
  // Codes are stored upper-case so "t-014" and "T-014" count as the same code.
  code: requiredText('Staff code', 20).toUpperCase(),
  name: requiredText('Name', 100),
  designation: requiredText('Designation', 100),
  department: requiredText('Department', 100),
  // Same trimming and lower-casing as the login schema, so the new user can log in with it.
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .pipe(z.email('Enter a valid email address')),
};

const initialPassword = z
  .string({ error: 'Initial password is required' })
  .min(8, 'Initial password must be at least 8 characters')
  // bcrypt only reads the first 72 bytes, so a longer password would be silently cut.
  .refine((value) => Buffer.byteLength(value) <= 72, 'Initial password is too long (max 72 bytes)');

/** POST /staff body. Fields like active or role are not listed, so zod drops them. */
export const createStaffSchema = z
  .object({
    ...staffFields,
    password: initialPassword,
    maxDuties: dutyLimit('Max duties').default(8),
    maxPerDay: dutyLimit('Max duties per day').default(2),
  })
  .refine((staff) => staff.maxPerDay <= staff.maxDuties, {
    message: PER_DAY_ABOVE_TOTAL,
    path: ['maxPerDay'],
  });

/** PATCH /staff/:id body: any subset of the fields. The limits are compared in the service. */
export const updateStaffSchema = z
  .object({
    ...staffFields,
    maxDuties: dutyLimit('Max duties'),
    maxPerDay: dutyLimit('Max duties per day'),
  })
  .partial();

/** GET /staff query: optional text search and active filter. */
export const listStaffQuerySchema = z.object({
  search: z.string().trim().max(100, 'Search must be at most 100 characters').optional(),
  active: z
    .enum(['true', 'false'], { error: 'active must be true or false' })
    .transform((value) => value === 'true')
    .optional(),
});

/** Parsed POST /staff body. */
export type CreateStaffInput = z.infer<typeof createStaffSchema>;
/** Parsed PATCH /staff/:id body. */
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
/** Parsed GET /staff query. */
export type ListStaffQuery = z.infer<typeof listStaffQuerySchema>;
