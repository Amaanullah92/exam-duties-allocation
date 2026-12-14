// State and API call behind the draft page's Publish button: ask, publish, then report the outcome.
import { useState } from 'react';
import { ApiError, apiFetch, errorMessage } from '@/lib/api';
import type { PublishResponse } from '@/lib/publishing';

/** Where the publish flow is: nothing, asking for confirmation, sending, or a result. */
export type PublishState =
  | { step: 'idle' }
  | { step: 'confirm' }
  | { step: 'publishing' }
  | { step: 'done'; result: PublishResponse }
  | { step: 'conflicts'; count: number; message: string }
  | { step: 'error'; message: string };

/**
 * Runs the publish flow. `onChanged` reloads the draft page afterwards, on success and failure,
 * because a publish removes the draft and a 409 means the screen may be out of date.
 */
export function usePublish(onChanged: () => void | Promise<void>) {
  const [state, setState] = useState<PublishState>({ step: 'idle' });

  async function confirm() {
    setState({ step: 'publishing' });
    try {
      const result = await apiFetch<PublishResponse>('/rosters/publish', { method: 'POST' });
      setState({ step: 'done', result });
    } catch (err) {
      setState(failure(err));
    }
    await onChanged();
  }

  return {
    state,
    ask: () => setState({ step: 'confirm' }),
    dismiss: () => setState({ step: 'idle' }),
    confirm,
  };
}

/** A 409 DRAFT_HAS_CONFLICTS carries the conflicting rows, so the screen can say how many. */
function failure(err: unknown): PublishState {
  if (err instanceof ApiError && err.code === 'DRAFT_HAS_CONFLICTS') {
    const details = err.details as { conflicts?: unknown[] } | undefined;
    return { step: 'conflicts', count: details?.conflicts?.length ?? 0, message: err.message };
  }
  return { step: 'error', message: errorMessage(err) };
}
