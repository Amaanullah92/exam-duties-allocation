'use client';

// A button that asks "Are you sure?" inline before doing something that cannot be undone.
import { useState } from 'react';
import { Button } from '@/components/ui';

type ConfirmButtonProps = {
  label: string;
  prompt: string;
  confirmLabel?: string;
  onConfirm: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
  loading?: boolean;
  disabled?: boolean;
};

/** Shows `label`; the first click swaps it for the prompt with Yes and Cancel buttons. */
export function ConfirmButton({
  label,
  prompt,
  confirmLabel = 'Yes',
  onConfirm,
  variant = 'secondary',
  size = 'sm',
  loading = false,
  disabled = false,
}: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <Button
        variant={variant}
        size={size}
        loading={loading}
        disabled={disabled}
        onClick={() => setAsking(true)}
      >
        {label}
      </Button>
    );
  }
  return (
    <span className="inline-flex items-center gap-2" role="group" aria-label={prompt}>
      <span className="text-sm text-slate-700">{prompt}</span>
      <Button
        variant="danger"
        size={size}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </Button>
      <Button variant="ghost" size={size} onClick={() => setAsking(false)}>
        Cancel
      </Button>
    </span>
  );
}
