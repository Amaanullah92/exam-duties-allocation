'use client';

// Small pop-up message in the bottom-right corner, used for live "your duties changed" news.
import { useEffect } from 'react';

const SHOW_FOR_MS = 6000;

type ToastProps = { message: string; onClose: () => void };

/** Shows the message, announces it to screen readers, and closes itself after a few seconds. */
export function Toast({ message, onClose }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(onClose, SHOW_FOR_MS);
    return () => clearTimeout(timer);
  }, [message, onClose]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-6 bottom-6 z-50 flex max-w-sm items-start gap-3 rounded-lg border border-indigo-200 bg-white px-4 py-3 shadow-lg print:hidden"
    >
      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-indigo-600" aria-hidden="true" />
      <p className="text-sm text-slate-800">{message}</p>
      <button
        type="button"
        onClick={onClose}
        className="ml-auto rounded px-1 text-slate-400 hover:text-slate-700"
        aria-label="Close message"
      >
        ×
      </button>
    </div>
  );
}
