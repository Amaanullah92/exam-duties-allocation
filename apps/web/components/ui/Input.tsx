// Shared text input and the error text shown under a field.
import { cn } from './cn';

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  invalid?: boolean;
};

/** A text input. `invalid` turns the border red and sets aria-invalid for screen readers. */
export function Input({ invalid = false, className, ...props }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(
        'block h-10 w-full rounded-md border bg-white px-3 text-sm text-slate-900 shadow-sm',
        'placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500',
        invalid
          ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
          : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20',
        className,
      )}
      {...props}
    />
  );
}

/** Error text for one field. Give it an id and point the input's aria-describedby at it. */
export function FieldError({ id, children }: { id?: string; children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="mt-1.5 text-sm text-red-600">
      {children}
    </p>
  );
}
