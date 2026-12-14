// Excel export with exceljs: a title row with the version and publish date, a bold header row
// with a filter, then the same flat rows as the CSV.
import ExcelJS from 'exceljs';
import { flatRows, type ExportHeading, type ExportTable } from './roster-table';

/** Row of the column headers; rows 1 and 2 hold the title and subtitle, row 3 is a gap. */
export const XLSX_HEADER_ROW = 4;

const MIN_WIDTH = 10;
const MAX_WIDTH = 60;

/** The table as an .xlsx file. */
export async function toXlsx(table: ExportTable, heading: ExportHeading): Promise<Buffer> {
  const rows = flatRows(table);
  const columnCount = rows[0].length;

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(`Roster by ${table.by}`, {
    // The header stays in view while scrolling down a long roster.
    views: [{ state: 'frozen', ySplit: XLSX_HEADER_ROW }],
  });

  sheet.getCell(1, 1).value = heading.title;
  sheet.getCell(1, 1).font = { bold: true, size: 14 };
  sheet.getCell(2, 1).value = heading.subtitle;
  sheet.getCell(2, 1).font = { italic: true, color: { argb: 'FF555555' } };
  sheet.mergeCells(1, 1, 1, columnCount);
  sheet.mergeCells(2, 1, 2, columnCount);

  rows.forEach((row, i) => {
    sheet.getRow(XLSX_HEADER_ROW + i).values = row;
  });

  const header = sheet.getRow(XLSX_HEADER_ROW);
  header.font = { bold: true };
  header.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } };
    cell.border = { bottom: { style: 'thin' } };
  });
  sheet.autoFilter = {
    from: { row: XLSX_HEADER_ROW, column: 1 },
    to: { row: XLSX_HEADER_ROW, column: columnCount },
  };

  // Each column is as wide as its longest text, within limits, so nothing is cut off or huge.
  for (let c = 0; c < columnCount; c++) {
    const longest = Math.max(...rows.map((row) => String(row[c] ?? '').length));
    sheet.getColumn(c + 1).width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, longest + 2));
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
