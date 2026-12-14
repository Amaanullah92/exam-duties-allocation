// Roster exports (FR-11): one version as a CSV, XLSX or PDF file. Every format starts from
// getRosterView, the same call the roster screens use, so a file always matches the screen.
import { toCsv } from './export/csv';
import { exportFileName, exportHeading, type ExportFormat } from './export/file-info';
import { toPdf } from './export/pdf';
import { toTable } from './export/roster-table';
import { toXlsx } from './export/xlsx';
import type { RosterViewBy } from './roster-view';
import { getRosterView } from './versions.service';

export type ExportFile = { body: Buffer; contentType: string; fileName: string };

const CONTENT_TYPES: Record<ExportFormat, string> = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};

/** Builds one version's roster file in the asked view and format (404 if the version is unknown). */
export async function exportRoster(
  versionId: number,
  by: RosterViewBy,
  format: ExportFormat,
): Promise<ExportFile> {
  const view = await getRosterView(versionId, by);
  const table = toTable(view);
  const heading = exportHeading(view.version, by);

  let body: Buffer;
  if (format === 'csv') body = Buffer.from(toCsv(table), 'utf8');
  else if (format === 'xlsx') body = await toXlsx(table, heading);
  else body = await toPdf(table, heading);

  return {
    body,
    contentType: CONTENT_TYPES[format],
    fileName: exportFileName(view.version, by, format),
  };
}
