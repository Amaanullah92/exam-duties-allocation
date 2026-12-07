// Keeps the login token in localStorage so a page refresh does not log the user out.

const TOKEN_KEY = 'examduties.token';

// localStorage only exists in the browser, not during server rendering or in tests.
const hasStorage = () => typeof window !== 'undefined' && !!window.localStorage;

/** Returns the stored token, or null when logged out. */
export function getToken(): string | null {
  return hasStorage() ? window.localStorage.getItem(TOKEN_KEY) : null;
}

/** Stores the token after a successful login. */
export function setToken(token: string): void {
  if (hasStorage()) window.localStorage.setItem(TOKEN_KEY, token);
}

/** Removes the token on logout or when the API says it is no longer valid. */
export function clearToken(): void {
  if (hasStorage()) window.localStorage.removeItem(TOKEN_KEY);
}
