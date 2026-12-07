// API client tests: token header, error mapping and network failures.
import { ApiError, apiFetch, errorMessage, fieldErrors } from '../api';
import { clearToken, getToken } from '../token';

jest.mock('../token', () => ({
  getToken: jest.fn(),
  clearToken: jest.fn(),
}));

// Replace the global fetch so no real HTTP request is made.
const mockFetch = jest.fn();
global.fetch = mockFetch as unknown as typeof fetch;

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  mockFetch.mockReset();
  (getToken as jest.Mock).mockReset();
  (clearToken as jest.Mock).mockReset();
});

describe('apiFetch', () => {
  it('sends the stored token and a JSON body', async () => {
    (getToken as jest.Mock).mockReturnValue('abc');
    mockFetch.mockResolvedValue(jsonResponse(200, { ok: true }));

    const result = await apiFetch('/rooms', { method: 'POST', body: { name: 'Room 1' } });

    expect(result).toEqual({ ok: true });
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('http://localhost:4000/api/rooms');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      Authorization: 'Bearer abc',
      'Content-Type': 'application/json',
    });
    expect(init.body).toBe('{"name":"Room 1"}');
  });

  it('sends no Authorization header when logged out', async () => {
    (getToken as jest.Mock).mockReturnValue(null);
    mockFetch.mockResolvedValue(jsonResponse(200, {}));

    await apiFetch('/health');

    expect(mockFetch.mock.calls[0][1].headers).toEqual({});
  });

  it('turns an API error body into an ApiError with its code and message', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse(409, { error: { code: 'CONFLICT', message: 'Room name already used' } }),
    );

    await expect(apiFetch('/rooms')).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'Room name already used',
    });
  });

  it('uses a readable fallback message when the error body is not JSON', async () => {
    mockFetch.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 403 }));

    await expect(apiFetch('/rooms')).rejects.toMatchObject({
      status: 403,
      message: 'You do not have permission to do this.',
    });
  });

  it('reports a network failure as NETWORK_ERROR', async () => {
    mockFetch.mockRejectedValue(new TypeError('fetch failed'));

    await expect(apiFetch('/rooms')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('clears the token when a request returns 401', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse(401, { error: { code: 'TOKEN_EXPIRED', message: 'Expired' } }),
    );

    await expect(apiFetch('/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(clearToken).toHaveBeenCalled();
  });

  it('keeps the token when login itself returns 401', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse(401, {
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
      }),
    );

    await expect(apiFetch('/auth/login', { method: 'POST', body: {} })).rejects.toMatchObject({
      message: 'Invalid email or password',
    });
    expect(clearToken).not.toHaveBeenCalled();
  });
});

describe('fieldErrors and errorMessage', () => {
  it('maps validation details to the first message per field', () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', [
      { path: 'email', message: 'Enter a valid email address' },
      { path: 'email', message: 'second message' },
      { path: 'password', message: 'Password is required' },
    ]);

    expect(fieldErrors(error)).toEqual({
      email: 'Enter a valid email address',
      password: 'Password is required',
    });
  });

  it('returns no field errors for other errors', () => {
    expect(fieldErrors(new Error('x'))).toEqual({});
  });

  it('never shows raw messages of unknown errors', () => {
    expect(errorMessage(new Error('TypeError: x is undefined'))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});
