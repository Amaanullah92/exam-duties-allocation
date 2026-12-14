// Roster exports on the coordinator screens: the export buttons, the file download and the print
// page's title. The files themselves are built by the API from the same roster view as the screen.
import { ApiError, AUTH_EXPIRED_EVENT } from './api';
import type { RosterViewBy, VersionHeader } from './publishing';
import { formatTimestamp } from './publishing';
import { clearToken, getToken } from './token';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

/** The download buttons, in the order they are shown. */
export const EXPORT_BUTTONS: { format: ExportFormat; label: string }[] = [
  { format: 'csv', label: 'CSV' },
  { format: 'xlsx', label: 'Excel' },
  { format: 'pdf', label: 'PDF' },
];

/** API path of one export, e.g. /rosters/4/export?format=pdf&by=staff. */
export function exportPath(versionId: number, by: RosterViewBy, format: ExportFormat): string {
  return `/rosters/${versionId}/export?format=${format}&by=${by}`;
}

/** Address of the print page for one version and view. */
export function printHref(versionId: number, by: RosterViewBy): string {
  return `/coordinator/versions/${versionId}/print?by=${by}`;
}

/** Reads the view from the print page's ?by=, falling back to staff for anything else. */
export function viewFromParam(value: string | null): RosterViewBy {
  return value === 'date' || value === 'room' ? value : 'staff';
}

/**
 * The file name from a Content-Disposition header (quoted, plain or RFC 5987 form), or the
 * fallback when there is none.
 */
export function fileNameFrom(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (encoded) return decodeURIComponent(encoded[1]);
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  return plain ? plain[1].trim() : fallback;
}

/** Title lines of the print page; the same words the API puts at the top of the XLSX and PDF. */
export function rosterTitle(version: VersionHeader, by: RosterViewBy) {
  const state = version.publishedAt
    ? `Published ${formatTimestamp(version.publishedAt)}`
    : 'Draft, not published';
  return {
    title: `Exam duty roster by ${by}`,
    subtitle: `Version ${version.versionNo} · ${state}`,
  };
}

/**
 * Downloads one export and saves it under the name the API gives. A plain link cannot send the
 * login token, so the file is fetched with it and handed to the browser as a blob.
 * Returns the file name; throws ApiError with a readable message on failure.
 */
export async function downloadExport(
  versionId: number,
  by: RosterViewBy,
  format: ExportFormat,
): Promise<string> {
  const token = getToken();
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api${exportPath(versionId, by, format)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Is the API running?');
  }
  if (!response.ok) throw await downloadError(response);

  const fileName = fileNameFrom(
    response.headers.get('Content-Disposition'),
    `roster-${versionId}-by-${by}.${format}`,
  );
  saveBlob(await response.blob(), fileName);
  return fileName;
}

/** Turns an error response into ApiError; a 401 ends the session, as apiFetch does. */
async function downloadError(response: Response): Promise<ApiError> {
  if (response.status === 401) {
    clearToken();
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  }
  const body = (await response.json().catch(() => null)) as {
    error?: { code?: string; message?: string };
  } | null;
  return new ApiError(
    response.status,
    body?.error?.code ?? 'UNKNOWN_ERROR',
    body?.error?.message ?? 'The file could not be downloaded. Please try again.',
  );
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoked on the next tick so the browser has started the download first.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
