// Export helpers: paths, file names from the response header, print page title and the
// download itself (token sent, file saved under the API's name, errors turned into ApiError).
import { ApiError } from '../api';
import {
  downloadExport,
  exportPath,
  fileNameFrom,
  printHref,
  rosterTitle,
  viewFromParam,
} from '../exports';
import { formatTimestamp, type VersionHeader } from '../publishing';
import { clearToken, getToken } from '../token';

jest.mock('../token', () => ({ getToken: jest.fn(), clearToken: jest.fn() }));

const mockFetch = jest.fn();
global.fetch = mockFetch as unknown as typeof fetch;

// The tests run in Node, so the few browser pieces the download uses are stubbed.
const click = jest.fn();
const link = { href: '', download: '', click, remove: jest.fn() };
(global as unknown as { document: unknown }).document = {
  createElement: () => link,
  body: { appendChild: jest.fn() },
};
URL.createObjectURL = jest.fn(() => 'blob:roster');
URL.revokeObjectURL = jest.fn();

beforeEach(() => {
  mockFetch.mockReset();
  click.mockReset();
  (getToken as jest.Mock).mockReturnValue('abc');
  (clearToken as jest.Mock).mockReset();
});

describe('paths', () => {
  it('builds the export and print addresses for a version and view', () => {
    expect(exportPath(4, 'room', 'pdf')).toBe('/rosters/4/export?format=pdf&by=room');
    expect(printHref(4, 'date')).toBe('/coordinator/versions/4/print?by=date');
  });

  it('reads the print view from ?by=, by staff for anything else', () => {
    expect(viewFromParam('date')).toBe('date');
    expect(viewFromParam('room')).toBe('room');
    expect(viewFromParam('course')).toBe('staff');
    expect(viewFromParam(null)).toBe('staff');
  });
});

describe('fileNameFrom', () => {
  it('reads plain, quoted and UTF-8 file names', () => {
    expect(fileNameFrom('attachment; filename=roster-v2-by-staff.pdf', 'x')).toBe(
      'roster-v2-by-staff.pdf',
    );
    expect(fileNameFrom('attachment; filename="roster-v2-by-date.csv"', 'x')).toBe(
      'roster-v2-by-date.csv',
    );
    expect(fileNameFrom("attachment; filename*=UTF-8''roster%20v2.xlsx", 'x')).toBe(
      'roster v2.xlsx',
    );
  });

  it('uses the fallback without a header or name', () => {
    expect(fileNameFrom(null, 'fallback.csv')).toBe('fallback.csv');
    expect(fileNameFrom('attachment', 'fallback.csv')).toBe('fallback.csv');
  });
});

describe('rosterTitle', () => {
  const header: VersionHeader = {
    id: 4,
    versionNo: 2,
    status: 'PUBLISHED',
    basedOnId: 3,
    createdAt: '2026-12-14T05:00:00Z',
    publishedAt: '2026-12-14T05:30:00Z',
  };

  it('names the view, the version and when it was published', () => {
    expect(rosterTitle(header, 'room')).toEqual({
      title: 'Exam duty roster by room',
      subtitle: `Version 2 · Published ${formatTimestamp('2026-12-14T05:30:00Z')}`,
    });
  });

  it('says when a version is still a draft', () => {
    const draft = { ...header, status: 'DRAFT' as const, publishedAt: null };
    expect(rosterTitle(draft, 'staff').subtitle).toBe('Version 2 · Draft, not published');
  });
});

describe('downloadExport', () => {
  it('sends the token and saves the file under the name the API gives', async () => {
    mockFetch.mockResolvedValue(
      new Response('%PDF-1.3', {
        status: 200,
        headers: { 'Content-Disposition': 'attachment; filename=roster-v2-by-staff.pdf' },
      }),
    );

    const name = await downloadExport(4, 'staff', 'pdf');

    expect(name).toBe('roster-v2-by-staff.pdf');
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('http://localhost:4000/api/rosters/4/export?format=pdf&by=staff');
    expect(init.headers).toEqual({ Authorization: 'Bearer abc' });
    expect(link.download).toBe('roster-v2-by-staff.pdf');
    expect(link.href).toBe('blob:roster');
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('turns an API error into ApiError and saves nothing', async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Roster version not found' } }),
        {
          status: 404,
        },
      ),
    );

    await expect(downloadExport(999, 'staff', 'csv')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Roster version not found',
    });
    expect(click).not.toHaveBeenCalled();
  });

  it('ends the session on 401', async () => {
    mockFetch.mockResolvedValue(new Response('', { status: 401 }));

    await expect(downloadExport(4, 'staff', 'csv')).rejects.toBeInstanceOf(ApiError);
    expect(clearToken).toHaveBeenCalled();
  });

  it('reports a network failure in plain words', async () => {
    mockFetch.mockRejectedValue(new TypeError('fetch failed'));

    await expect(downloadExport(4, 'staff', 'xlsx')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });
});
