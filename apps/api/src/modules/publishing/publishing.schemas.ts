// zod schemas for the publishing routes: the roster view and export choices, and the change log filters and pagination.
import { z } from 'zod';
import { ChangeAction } from '../../generated/prisma/enums';
import { dateField, pathIdField } from '../masterdata/common.schemas';
import { EXPORT_FORMATS } from './export/file-info';
import { ROSTER_VIEWS } from './roster-view';

/** Rows per change log page when the client does not ask for a size. */
export const DEFAULT_PAGE_SIZE = 20;
/** Largest page the client may ask for, so one request cannot read the whole table. */
export const MAX_PAGE_SIZE = 100;

/** GET /changelog: optional filters, then page and page size. */
export const changeLogQuerySchema = z
  .object({
    action: z.enum(ChangeAction, { error: 'Unknown change log action' }).optional(),
    versionId: pathIdField.optional(),
    from: dateField.optional(),
    to: dateField.optional(),
    page: z.coerce
      .number({ error: 'Page must be a number' })
      .int('Page must be a whole number')
      .min(1, 'Page starts at 1')
      .default(1),
    pageSize: z.coerce
      .number({ error: 'Page size must be a number' })
      .int('Page size must be a whole number')
      .min(1, 'Page size must be at least 1')
      .max(MAX_PAGE_SIZE, `Page size cannot be more than ${MAX_PAGE_SIZE}`)
      .default(DEFAULT_PAGE_SIZE),
  })
  // YYYY-MM-DD strings sort like dates, so a plain comparison is enough.
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    path: ['to'],
    message: 'The end date must be on or after the start date',
  });
export type ChangeLogQuery = z.infer<typeof changeLogQuerySchema>;

/** GET /rosters/:id/view: which grouping to return; by staff when not given. */
export const rosterViewQuerySchema = z.object({
  by: z.enum(ROSTER_VIEWS, { error: 'View must be staff, date or room' }).default('staff'),
});
export type RosterViewQuery = z.infer<typeof rosterViewQuerySchema>;

/** GET /rosters/:id/export: the file format (required) and the view, by staff when not given. */
export const exportQuerySchema = rosterViewQuerySchema.extend({
  format: z.enum(EXPORT_FORMATS, { error: 'Format must be csv, xlsx or pdf' }),
});
export type ExportQuery = z.infer<typeof exportQuerySchema>;
