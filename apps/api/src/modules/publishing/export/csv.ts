// CSV export: one header row, then one line per row with its group's key cells in front,
// so the file can be sorted and filtered in a spreadsheet.
import { flatRows, type Cell, type ExportTable } from './roster-table';

// Excel only reads a CSV as UTF-8 (names, the "–" in times) when the file starts with a BOM.
const BOM = '﻿';

/** The table as CSV text: UTF-8 BOM, CRLF line ends, quoted where needed. */
export function toCsv(table: ExportTable): string {
  const lines = flatRows(table).map((row) => row.map(csvCell).join(','));
  return BOM + lines.join('\r\n') + '\r\n';
}

/** One cell, quoted when it holds a comma, quote or line break, with quotes doubled. */
export function csvCell(cell: Cell): string {
  if (typeof cell === 'number') return String(cell);
  // A leading = + - @ would make a spreadsheet run the text as a formula, so it is made plain text.
  const text = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
