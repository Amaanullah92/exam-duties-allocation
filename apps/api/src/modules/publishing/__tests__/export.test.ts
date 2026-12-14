// Roster exports without a database: the rows built from groupRoster, the CSV text and escaping,
// the XLSX file read back with exceljs, the PDF bytes, and file names and titles.
import ExcelJS from 'exceljs';
import type { AssignmentView } from '../../allocation/roster-views';
import { csvCell, toCsv } from '../export/csv';
import { exportFileName, exportHeading } from '../export/file-info';
import { formatTimestamp } from '../export/format';
import { pdfDefinition, toPdf } from '../export/pdf';
import { flatRows, toTable } from '../export/roster-table';
import { toXlsx, XLSX_HEADER_ROW } from '../export/xlsx';
import { groupRoster } from '../roster-view';

const MORNING = { id: 1, date: '2027-01-11', startMin: 540, endMin: 720 };
const DAY2 = { id: 2, date: '2027-01-12', startMin: 540, endMin: 660 };

const roomA = { id: 1, name: 'Room 101' };
const lab = { id: 2, name: 'Lab 1' };

const person = (id: number, name = `Teacher ${id}`) => ({ id, code: `T-00${id}`, name });

function seat(
  id: number,
  staffId: number,
  session: typeof MORNING,
  room: typeof roomA,
  course = 'Software Construction',
): AssignmentView {
  return {
    id,
    kind: 'PRIMARY',
    source: 'AUTO',
    staff: person(staffId),
    session,
    sessionRoom: {
      id: room.id * 10 + session.id,
      room,
      courseCode: 'SEN-311',
      courseTitle: course,
    },
  };
}

const standby = (id: number, staffId: number, session: typeof MORNING): AssignmentView => ({
  id,
  kind: 'STANDBY',
  source: 'AUTO',
  staff: person(staffId),
  session,
  sessionRoom: null,
});

const roster: AssignmentView[] = [
  seat(4, 1, DAY2, roomA),
  standby(3, 3, MORNING),
  seat(2, 2, MORNING, lab),
  seat(1, 1, MORNING, roomA),
];

const heading = { title: 'Exam duty roster by staff', subtitle: 'Version 2 · Published X' };

describe('toTable', () => {
  it('by staff: one group per person with duty count, hours and standby in the key', () => {
    const table = toTable(groupRoster(roster, 'staff'));

    expect(table.groupColumns).toEqual(['Staff code', 'Staff name', 'Duties', 'Hours', 'Standby']);
    expect(table.columns).toEqual(['Date', 'Time', 'Duty', 'Room', 'Course']);
    expect(table.groups.map((g) => g.key)).toEqual([
      ['T-001', 'Teacher 1', 2, 5, 0],
      ['T-002', 'Teacher 2', 1, 3, 0],
      // Standby is listed but not counted in duties or hours (BR-09).
      ['T-003', 'Teacher 3', 0, 0, 1],
    ]);
    expect(table.groups[0].heading).toBe('T-001 Teacher 1 — 2 duties, 5 h');
    expect(table.groups[2].heading).toBe('T-003 Teacher 3 — 0 duties, 0 h, 1 standby');
    expect(table.groups[0].rows).toEqual([
      ['Mon 11 Jan 2027', '09:00–12:00', 'Room seat', 'Room 101', 'SEN-311 Software Construction'],
      ['Tue 12 Jan 2027', '09:00–11:00', 'Room seat', 'Room 101', 'SEN-311 Software Construction'],
    ]);
    expect(table.groups[2].rows).toEqual([['Mon 11 Jan 2027', '09:00–12:00', 'Standby', '', '']]);
  });

  it('by date: rooms by name, then a Standby row for the session', () => {
    const table = toTable(groupRoster(roster, 'date'));

    expect(table.groups.map((g) => g.heading)).toEqual(['Mon 11 Jan 2027', 'Tue 12 Jan 2027']);
    expect(table.groups[0].rows).toEqual([
      ['09:00–12:00', 'Lab 1', 'SEN-311 Software Construction', 'T-002 Teacher 2'],
      ['09:00–12:00', 'Room 101', 'SEN-311 Software Construction', 'T-001 Teacher 1'],
      ['09:00–12:00', 'Standby', '', 'T-003 Teacher 3'],
    ]);
  });

  it('by room: rooms by name, and standby as its own last group', () => {
    const table = toTable(groupRoster(roster, 'room'));

    expect(table.groups.map((g) => g.heading)).toEqual(['Lab 1', 'Room 101', 'Standby (no room)']);
    expect(table.groups[1].rows).toHaveLength(2);
    expect(table.groups[2]).toEqual({
      heading: 'Standby (no room)',
      key: ['Standby'],
      rows: [['Mon 11 Jan 2027', '09:00–12:00', '', 'T-003 Teacher 3']],
    });
  });

  it('by room: no standby group when nobody is on standby', () => {
    const table = toTable(groupRoster([seat(1, 1, MORNING, roomA)], 'room'));

    expect(table.groups.map((g) => g.heading)).toEqual(['Room 101']);
  });

  it('flatRows puts the header first and the group key in front of every row', () => {
    const rows = flatRows(toTable(groupRoster(roster, 'date')));

    expect(rows[0]).toEqual(['Date', 'Time', 'Room', 'Course', 'Invigilators']);
    expect(rows).toHaveLength(1 + 4);
    expect(rows[4]).toEqual([
      'Tue 12 Jan 2027',
      '09:00–11:00',
      'Room 101',
      'SEN-311 Software Construction',
      'T-001 Teacher 1',
    ]);
  });
});

describe('CSV', () => {
  it('starts with a UTF-8 BOM, uses CRLF and has one line per row', () => {
    const csv = toCsv(toTable(groupRoster(roster, 'staff')));

    expect(csv.startsWith('﻿')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe('Staff code,Staff name,Duties,Hours,Standby,Date,Time,Duty,Room,Course');
    expect(lines[1]).toBe(
      'T-001,Teacher 1,2,5,0,Mon 11 Jan 2027,09:00–12:00,Room seat,Room 101,SEN-311 Software Construction',
    );
    // 1 header + 4 rows, and a final line break.
    expect(lines).toHaveLength(6);
    expect(lines[5]).toBe('');
  });

  it('quotes commas, quotes and line breaks, doubling the quotes', () => {
    expect(csvCell('Software, Construction')).toBe('"Software, Construction"');
    expect(csvCell('The "big" one')).toBe('"The ""big"" one"');
    expect(csvCell('Line 1\nLine 2')).toBe('"Line 1\nLine 2"');
    expect(csvCell('Plain text')).toBe('Plain text');
    expect(csvCell(7.5)).toBe('7.5');
  });

  it('turns text a spreadsheet would run as a formula into plain text', () => {
    expect(csvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)");
    expect(csvCell('+92 300')).toBe("'+92 300");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('=HYPERLINK("x","y")')).toBe('"\'=HYPERLINK(""x"",""y"")"');
  });

  it('escapes a course title with a comma and quotes inside a whole file', () => {
    const csv = toCsv(
      toTable(groupRoster([seat(1, 1, MORNING, roomA, 'Data, "Big" Ideas')], 'room')),
    );

    expect(csv).toContain(
      'Room 101,Mon 11 Jan 2027,09:00–12:00,"SEN-311 Data, ""Big"" Ideas",T-001 Teacher 1',
    );
  });

  it('is only the header for an empty roster', () => {
    expect(toCsv(toTable(groupRoster([], 'date')))).toBe('﻿Date,Time,Room,Course,Invigilators\r\n');
  });
});

describe('XLSX', () => {
  async function readBack(buffer: Buffer) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    return workbook.worksheets[0];
  }

  it('has the title and subtitle, a bold header and the same rows as the CSV', async () => {
    const table = toTable(groupRoster(roster, 'staff'));
    const sheet = await readBack(await toXlsx(table, heading));

    expect(sheet.name).toBe('Roster by staff');
    expect(sheet.getCell('A1').value).toBe('Exam duty roster by staff');
    expect(sheet.getCell('A1').font?.bold).toBe(true);
    expect(sheet.getCell('A2').value).toBe('Version 2 · Published X');

    const header = sheet.getRow(XLSX_HEADER_ROW);
    expect(header.getCell(1).value).toBe('Staff code');
    expect(header.getCell(10).value).toBe('Course');
    expect(header.getCell(1).font?.bold).toBe(true);

    const first = sheet.getRow(XLSX_HEADER_ROW + 1);
    expect(first.getCell(1).value).toBe('T-001');
    // Counts and hours stay numbers, so a spreadsheet can add them up.
    expect(first.getCell(3).value).toBe(2);
    expect(first.getCell(4).value).toBe(5);
    expect(sheet.getRow(XLSX_HEADER_ROW + 4).getCell(8).value).toBe('Standby');
    expect(sheet.rowCount).toBe(XLSX_HEADER_ROW + 4);
  });

  it('sets column widths from the longest text, within limits', async () => {
    const sheet = await readBack(await toXlsx(toTable(groupRoster(roster, 'staff')), heading));

    // "Standby" header (7 chars) is short, so the minimum width applies.
    expect(sheet.getColumn(5).width).toBe(10);
    // "SEN-311 Software Construction" is 29 characters, plus 2 of padding.
    expect(sheet.getColumn(10).width).toBe(31);
  });
});

describe('PDF', () => {
  it('is a real PDF file', async () => {
    const pdf = await toPdf(toTable(groupRoster(roster, 'room')), heading);

    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(pdf.subarray(-6).toString('latin1')).toContain('%%EOF');
  });

  it('is A4 with the title, one table per group and page numbers', () => {
    const doc = pdfDefinition(toTable(groupRoster(roster, 'room')), heading);

    expect(doc.pageSize).toBe('A4');
    const content = doc.content as {
      text?: string;
      table?: { headerRows: number; body: unknown[][] };
    }[];
    expect(content[0].text).toBe('Exam duty roster by staff');
    expect(content[1].text).toBe('Version 2 · Published X');
    const tables = content.slice(2).map((c) => c.table!);
    expect(tables).toHaveLength(3);
    // The heading and column rows repeat when a group runs onto the next page.
    expect(tables[0].headerRows).toBe(2);
    expect(tables[0].body[0][0]).toMatchObject({ text: 'Lab 1', colSpan: 4 });
    const footer = doc.footer as (current: number, total: number) => { text: string };
    expect(footer(2, 5).text).toBe('Page 2 of 5');
  });

  it('says so when the version has no assignments', async () => {
    const doc = pdfDefinition(toTable(groupRoster([], 'staff')), heading);

    expect((doc.content as { text?: string }[])[2].text).toBe('This version has no assignments.');
    const pdf = await toPdf(toTable(groupRoster([], 'staff')), heading);
    expect(pdf.subarray(0, 4).toString('latin1')).toBe('%PDF');
  });
});

describe('file names and titles', () => {
  const published = {
    versionNo: 2,
    status: 'PUBLISHED',
    publishedAt: new Date(2026, 11, 14, 10, 30),
  };
  const draft = { versionNo: 3, status: 'DRAFT', publishedAt: null };

  it('names files by version, view and format, and marks drafts', () => {
    expect(exportFileName(published, 'staff', 'pdf')).toBe('roster-v2-by-staff.pdf');
    expect(exportFileName(published, 'room', 'xlsx')).toBe('roster-v2-by-room.xlsx');
    expect(exportFileName(draft, 'date', 'csv')).toBe('roster-v3-draft-by-date.csv');
  });

  it('titles a published version with its publish time and a draft as not published', () => {
    expect(exportHeading(published, 'date')).toEqual({
      title: 'Exam duty roster by date',
      subtitle: `Version 2 · Published ${formatTimestamp(published.publishedAt)}`,
    });
    expect(formatTimestamp(published.publishedAt)).toBe('Mon 14 Dec 2026, 10:30');
    expect(exportHeading(draft, 'room').subtitle).toBe('Version 3 · Draft, not published');
  });
});
