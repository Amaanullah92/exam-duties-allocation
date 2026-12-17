// One dashboard number card, and the loading and error lines shared by the dashboard sections.
import Link from 'next/link';
import { Alert, Button, Card, cn, Spinner } from '@/components/ui';

type TileProps = {
  label: string;
  value: number | null;
  /** Short words under the number; says what a highlighted value means, so colour is never alone. */
  note?: string;
  /** Highlights the value in amber when something needs the coordinator's attention. */
  attention?: boolean;
  href?: string;
  linkText?: string;
};

/** A labelled number with an optional note and link. A null value shows a dash. */
export function Tile({ label, value, note, attention = false, href, linkText }: TileProps) {
  return (
    <Card className="flex flex-col px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p
        className={cn(
          'mt-1 text-2xl font-semibold tabular-nums',
          attention ? 'text-amber-700' : 'text-slate-900',
        )}
      >
        {value ?? '–'}
      </p>
      {note && <p className="mt-0.5 text-xs text-slate-500">{note}</p>}
      {href && (
        <Link
          href={href}
          className="mt-2 text-sm font-medium text-indigo-700 hover:text-indigo-900 hover:underline"
        >
          {linkText ?? 'Open'}
        </Link>
      )}
    </Card>
  );
}

/** "Loading …" with a spinner, for a section that has not answered yet. */
export function LoadingLine({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-slate-500">
      <Spinner className="size-4" /> {text}
    </p>
  );
}

/** A section's own error with a retry button; the rest of the dashboard keeps working. */
export function SectionError({
  what,
  message,
  retry,
}: {
  what: string;
  message: string;
  retry: () => void;
}) {
  return (
    <Alert tone="error" title={`Could not load ${what}`}>
      <p>{message}</p>
      <Button size="sm" variant="secondary" className="mt-2" onClick={retry}>
        Try again
      </Button>
    </Alert>
  );
}
