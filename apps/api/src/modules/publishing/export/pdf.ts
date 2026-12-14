// PDF export with pdfmake: A4, a title with the version and publish date, one table per group
// and "Page x of y" at the bottom.
import PdfPrinter from 'pdfmake';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { ExportHeading, ExportTable } from './roster-table';

// Helvetica is one of the 14 fonts every PDF reader has, so no font file is needed on the server
// or in the Docker image.
const printer = new PdfPrinter({
  Helvetica: {
    normal: 'Helvetica',
    bold: 'Helvetica-Bold',
    italics: 'Helvetica-Oblique',
    bolditalics: 'Helvetica-BoldOblique',
  },
});

/** Columns with long text share the spare width; the rest are as wide as their content. */
const WIDE_COLUMNS = new Set(['Course', 'Invigilators']);

/** The table as a PDF file. */
export function toPdf(table: ExportTable, heading: ExportHeading): Promise<Buffer> {
  // The document holds only our own text and tables, never an image or a file path to load.
  const doc = printer.createPdfKitDocument(pdfDefinition(table, heading));
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

/** The pdfmake document, kept apart from rendering so its layout is easy to read. */
export function pdfDefinition(table: ExportTable, heading: ExportHeading): TDocumentDefinitions {
  const groups: Content[] =
    table.groups.length > 0
      ? table.groups.map((group) => groupTable(table, group))
      : [{ text: 'This version has no assignments.', italics: true }];

  return {
    pageSize: 'A4',
    pageMargins: [36, 40, 36, 44],
    info: { title: heading.title, subject: heading.subtitle },
    defaultStyle: { font: 'Helvetica', fontSize: 9 },
    content: [
      { text: heading.title, fontSize: 16, bold: true },
      { text: heading.subtitle, color: '#555555', margin: [0, 2, 0, 12] },
      ...groups,
    ],
    footer: (current, total) => ({
      text: `Page ${current} of ${total}`,
      alignment: 'center',
      fontSize: 8,
      color: '#555555',
      margin: [0, 16, 0, 0],
    }),
  };
}

/**
 * One group as a table whose first row is the group heading. Both top rows are header rows, so a
 * group that runs onto the next page repeats its heading there, and a heading is never left alone.
 */
function groupTable(table: ExportTable, group: ExportTable['groups'][number]): Content {
  const span = table.columns.length;
  const headingRow: TableCell[] = [
    { text: group.heading, bold: true, fontSize: 11, colSpan: span, margin: [0, 2, 0, 2] },
    ...Array.from({ length: span - 1 }, () => ({})),
  ];
  const columnRow: TableCell[] = table.columns.map((c) => ({
    text: c,
    bold: true,
    fillColor: '#e5e7eb',
  }));
  // Short columns never wrap: pdfmake measures the "–" in times a little narrow and would
  // otherwise push the last digit onto a second line.
  const bodyRows: TableCell[][] = group.rows.map((row) =>
    row.map((cell, i) => ({ text: String(cell), noWrap: !WIDE_COLUMNS.has(table.columns[i]) })),
  );

  return {
    table: {
      headerRows: 2,
      keepWithHeaderRows: 1,
      dontBreakRows: true,
      widths: table.columns.map((c) => (WIDE_COLUMNS.has(c) ? '*' : 'auto')),
      body: [headingRow, columnRow, ...bodyRows],
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 14],
  };
}
