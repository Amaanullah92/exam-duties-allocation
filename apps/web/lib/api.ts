// Small fetch wrapper for the Express API: adds the token and turns error responses into ApiError.
import { clearToken, getToken } from './token';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/** Fired on window when the API rejects the stored token; the auth provider logs the user out. */
export const AUTH_EXPIRED_EVENT = 'auth:expired';

/** One field problem from a 400 VALIDATION_ERROR response. */
export type ErrorDetail = { path: string; message: string };

/** An error from the API with a readable message and the API's error code. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
};

const FALLBACK_MESSAGES: Record<number, string> = {
  400: 'The request was not valid.',
  401: 'Please log in again.',
  403: 'You do not have permission to do this.',
  404: 'Not found.',
  409: 'This conflicts with existing data.',
};

/** Calls the API at /api + path and returns the parsed JSON, or throws ApiError. */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  // Only bodies are JSON; a GET with Content-Type would trigger an extra CORS preflight.
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Is the API running?');
  }

  const data = await readJson(response);
  if (response.ok) return data as T;

  const error = toApiError(response.status, data);
  // A 401 on any call other than login means the session is over.
  if (response.status === 401 && path !== '/auth/login') {
    clearToken();
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  }
  throw error;
}

/** Turns VALIDATION_ERROR details into { field: message } for showing under form fields. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return {};
  const result: Record<string, string> = {};
  for (const detail of error.details as ErrorDetail[]) {
    if (detail.path && !result[detail.path]) result[detail.path] = detail.message;
  }
  return result;
}

/** Returns a message that is safe to show for any thrown value. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'Something went wrong. Please try again.';
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function toApiError(status: number, data: unknown): ApiError {
  const body = data as { error?: { code?: string; message?: string; details?: unknown } } | null;
  const message =
    body?.error?.message ?? FALLBACK_MESSAGES[status] ?? 'Something went wrong. Please try again.';
  return new ApiError(status, body?.error?.code ?? 'UNKNOWN_ERROR', message, body?.error?.details);
}
