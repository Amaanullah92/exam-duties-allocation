// Loads one piece of dashboard data on its own, so one failing endpoint does not blank the page.
import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '@/lib/api';

/** The state of one load: data once it arrives, or the error message, and a way to retry. */
export type Loaded<T> = { data: T | null; error: string | null; reload: () => void };

/** Runs `load` once on mount (and again on reload) and keeps its result or error. */
export function useLoad<T>(load: () => Promise<T>): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Ignore a slow answer that arrives after the page was left or reloaded.
    let current = true;
    load()
      .then((result) => {
        if (!current) return;
        setData(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (current) setError(errorMessage(err));
      });
    return () => {
      current = false;
    };
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { data, error, reload };
}
