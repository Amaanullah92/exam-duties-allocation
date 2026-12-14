'use client';

// Export buttons for the roster view on screen: CSV, Excel and PDF downloads and the print page.
import Link from 'next/link';
import { useState } from 'react';
import { Alert, Button } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { downloadExport, EXPORT_BUTTONS, printHref, type ExportFormat } from '@/lib/exports';
import { VIEW_LABELS, type RosterViewBy } from '@/lib/publishing';

type ExportButtonsProps = { versionId: number; by: RosterViewBy };

/** Downloads the current tab's view; one download at a time, with any error shown below. */
export function ExportButtons({ versionId, by }: ExportButtonsProps) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download(format: ExportFormat) {
    setBusy(format);
    setError(null);
    try {
      await downloadExport(versionId, by, format);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="mr-1 text-sm text-slate-500">Export {VIEW_LABELS[by].toLowerCase()}:</span>
        {EXPORT_BUTTONS.map(({ format, label }) => (
          <Button
            key={format}
            size="sm"
            variant="secondary"
            loading={busy === format}
            disabled={busy !== null}
            onClick={() => void download(format)}
            aria-label={`Download ${VIEW_LABELS[by].toLowerCase()} as ${label}`}
          >
            {label}
          </Button>
        ))}
        <Link
          href={printHref(versionId, by)}
          className="inline-flex h-8 items-center rounded-md bg-white px-3 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-inset ring-slate-300 hover:bg-slate-50"
        >
          Print
        </Link>
      </div>
      {error && <Alert tone="error">Could not download the file: {error}</Alert>}
    </div>
  );
}
