// File details of a roster export that need no database: the formats, the file name and the
// title lines printed above the table.
import type { RosterViewBy } from '../roster-view';
import { formatTimestamp } from './format';
import type { ExportHeading } from './roster-table';

/** The file formats a roster can be exported to. */
export const EXPORT_FORMATS = ['csv', 'xlsx', 'pdf'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

type VersionHeader = { versionNo: number; status: string; publishedAt: Date | null };

/** "Exam duty roster by staff" and "Version 2 · Published Mon 14 Dec 2026, 10:30". */
export function exportHeading(version: VersionHeader, by: RosterViewBy): ExportHeading {
  const state = version.publishedAt
    ? `Published ${formatTimestamp(version.publishedAt)}`
    : 'Draft, not published';
  return {
    title: `Exam duty roster by ${by}`,
    subtitle: `Version ${version.versionNo} · ${state}`,
  };
}

/** "roster-v2-by-staff.pdf"; a draft says so ("roster-v3-draft-by-date.csv") so nobody takes it for a published one. */
export function exportFileName(
  version: VersionHeader,
  by: RosterViewBy,
  format: ExportFormat,
): string {
  const draft = version.status === 'PUBLISHED' ? '' : '-draft';
  return `roster-v${version.versionNo}${draft}-by-${by}.${format}`;
}
