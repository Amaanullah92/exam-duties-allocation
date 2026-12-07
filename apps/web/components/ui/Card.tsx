// Card container with optional header, title and content parts.
import { cn } from './cn';

type DivProps = React.HTMLAttributes<HTMLDivElement>;

/** A white panel with a border, used to group content on a page. */
export function Card({ className, ...props }: DivProps) {
  return (
    <div
      className={cn('rounded-lg border border-slate-200 bg-white shadow-sm', className)}
      {...props}
    />
  );
}

/** Top area of a card, separated by a line; put a CardTitle and optional actions in it. */
export function CardHeader({ className, ...props }: DivProps) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4',
        className,
      )}
      {...props}
    />
  );
}

/** Heading inside a CardHeader. */
export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('text-base font-semibold text-slate-900', className)} {...props} />;
}

/** Main padded area of a card. */
export function CardContent({ className, ...props }: DivProps) {
  return <div className={cn('px-5 py-4', className)} {...props} />;
}
