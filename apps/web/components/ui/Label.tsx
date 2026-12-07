// Shared form label.
import { cn } from './cn';

/** A label for a form field; pass htmlFor with the input's id. */
export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('mb-1.5 block text-sm font-medium text-slate-700', className)}
      {...props}
    />
  );
}
