// GET /api/rosters/:id/export: headers, file names and content for each format, built from the
// same snapshot as the roster view, plus 400 for a bad format or view and 404 for an unknown version.
import ExcelJS from 'exceljs';
import request from 'supertest';
import { createApp } from '../../../core/app';
import { prisma } from '../../../core/prisma';
import { XLSX_HEADER_ROW } from '../export/xlsx';
import {
  coordinatorAuth,
  draftV2,
  fullRoster,
  publishedV1,
  useWorld,
  V1_ID,
  V2_ID,
  type MockDb,
} from './fixtures';

jest.mock('../../../core/prisma', () => jest.requireActual('./fixtures').prismaMock());

const db = prisma as unknown as MockDb;
const app = createApp();

/** Reads the whole response body as bytes, whatever its content type. */
function download(path: string) {
  return request(app)
    .get(path)
    .set('Authorization', coordinatorAuth)
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
}

const frozen = {
  id: 1,
  kind: 'PRIMARY',
  source: 'AUTO',
  staff: { id: 1, code: 'T-001', name: 'Frozen Name' },
  session: { id: 1, date: '2027-01-12', startMin: 540, endMin: 720 },
  sessionRoom: { id: 10, room: { id: 1, name: 'Room 101' }, courseCode: 'CS-10', courseTitle: 'X' },
};
const v1WithSnapshot = {
  ...publishedV1,
  snapshot: {
    versionNo: 1,
    counts: { assignments: 1, primary: 1, standby: 0, openSeats: 0, openStandby: 0 },
    assignments: [frozen],
  },
};

beforeEach(() => {
  jest.resetAllMocks();
  useWorld(db, { versions: [v1WithSnapshot, draftV2], rows: fullRoster(V2_ID) });
});

describe('GET /api/rosters/:id/export', () => {
  it('sends a CSV of the published snapshot with a file name and BOM', async () => {
    const res = await download(`/api/rosters/${V1_ID}/export?format=csv&by=staff`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toBe('attachment; filename=roster-v1-by-staff.csv');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['access-control-expose-headers']).toBe('Content-Disposition');
    const text = (res.body as Buffer).toString('utf8');
    expect(text.startsWith('﻿')).toBe(true);
    // The frozen name proves the file came from the snapshot, like the screen.
    expect(text).toContain('T-001,Frozen Name,1,3,0,Tue 12 Jan 2027,09:00–12:00');
    expect(db.assignment.findMany).not.toHaveBeenCalled();
  });

  it('sends an XLSX that exceljs can read back', async () => {
    const res = await download(`/api/rosters/${V1_ID}/export?format=xlsx&by=room`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(res.headers['content-disposition']).toBe('attachment; filename=roster-v1-by-room.xlsx');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    expect(sheet.getCell('A1').value).toBe('Exam duty roster by room');
    expect(String(sheet.getCell('A2').value)).toMatch(/^Version 1 · Published /);
    expect(sheet.getRow(XLSX_HEADER_ROW + 1).getCell(1).value).toBe('Room 101');
  });

  it('sends a PDF', async () => {
    const res = await download(`/api/rosters/${V1_ID}/export?format=pdf&by=date`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe('attachment; filename=roster-v1-by-date.pdf');
    expect((res.body as Buffer).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('exports a draft live and marks it in the file name; by staff when no view is given', async () => {
    const res = await download(`/api/rosters/${V2_ID}/export?format=csv`);

    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename=roster-v2-draft-by-staff.csv',
    );
    expect(db.assignment.findMany).toHaveBeenCalled();
  });

  it.each([
    ['an unknown format', 'format=docx', 'Format must be csv, xlsx or pdf'],
    ['a missing format', 'by=staff', 'Format must be csv, xlsx or pdf'],
    ['an unknown view', 'format=csv&by=course', 'View must be staff, date or room'],
  ])('returns 400 for %s', async (_case, query, message) => {
    const res = await download(`/api/rosters/${V1_ID}/export?${query}`);

    expect(res.status).toBe(400);
    const body = JSON.parse((res.body as Buffer).toString('utf8'));
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message + JSON.stringify(body.error.details)).toContain(message);
  });

  it('returns 400 for an id that is not a number', async () => {
    const res = await download('/api/rosters/abc/export?format=csv');

    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown version', async () => {
    const res = await download('/api/rosters/999/export?format=pdf');

    expect(res.status).toBe(404);
    const body = JSON.parse((res.body as Buffer).toString('utf8'));
    expect(body.error.code).toBe('NOT_FOUND');
  });
});
