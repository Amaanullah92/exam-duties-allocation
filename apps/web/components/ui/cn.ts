// Joins class names and skips empty values, e.g. cn('px-2', isActive && 'bg-indigo-50').

/** Combines Tailwind class names, ignoring false, null and undefined. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
