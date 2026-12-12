'use client';

// Page frame for logged-in users: sidebar navigation on the left, user bar on top, content area.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Badge, Button, cn } from '@/components/ui';
import { useAuth } from '@/lib/auth';

/** One sidebar link. `badge` shows a count pill when above 0 (e.g. unread notifications). */
export type NavItem = { href: string; label: string; badge?: number };

type AppShellProps = {
  nav: NavItem[];
  // The section's root link (e.g. /coordinator) is active only on that exact path.
  rootHref: string;
  children: React.ReactNode;
};

/** Sidebar layout shared by the coordinator and staff areas. */
export function AppShell({ nav, rootHref, children }: AppShellProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const isActive = (href: string) =>
    href === rootHref ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white print:hidden">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <BrandMark />
          <div className="leading-tight">
            <p className="text-sm font-semibold text-slate-900">Exam Duties</p>
            <p className="text-xs text-slate-500">Allocation System</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Main">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? 'page' : undefined}
              className={cn(
                'block rounded-md px-3 py-2 text-sm font-medium transition-colors',
                isActive(item.href)
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              )}
            >
              {item.label}
              {!!item.badge && <NavBadge count={item.badge} />}
            </Link>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-end gap-4 border-b border-slate-200 bg-white/90 px-6 backdrop-blur print:hidden">
          {user && (
            <div className="flex items-center gap-3">
              <div className="text-right leading-tight">
                <p className="text-sm font-medium text-slate-900">{user.name}</p>
                <p className="text-xs text-slate-500">{user.email}</p>
              </div>
              <Badge tone={user.role === 'COORDINATOR' ? 'primary' : 'neutral'}>
                {user.role === 'COORDINATOR' ? 'Coordinator' : 'Staff'}
              </Badge>
            </div>
          )}
          <Button variant="secondary" size="sm" onClick={logout}>
            Log out
          </Button>
        </header>
        <main className="flex-1 px-6 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

/** Count pill at the right of a sidebar link; very large counts show as "99+". */
function NavBadge({ count }: { count: number }) {
  return (
    <span
      className="float-right rounded-full bg-indigo-600 px-1.5 text-xs leading-5 font-semibold text-white"
      aria-label={`${count} unread`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

/** Small square logo with the app initials. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'flex size-8 items-center justify-center rounded-md bg-indigo-600 text-xs font-bold text-white',
        className,
      )}
      aria-hidden="true"
    >
      ED
    </span>
  );
}
