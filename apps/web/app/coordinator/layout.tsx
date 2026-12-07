// Layout for every coordinator page: only coordinators get in, with the coordinator sidebar.
import { RoleGuard } from '@/components/auth/RoleGuard';
import { AppShell, type NavItem } from '@/components/layout/AppShell';

const coordinatorNav: NavItem[] = [
  { href: '/coordinator', label: 'Dashboard' },
  { href: '/coordinator/staff', label: 'Staff' },
  { href: '/coordinator/rooms', label: 'Rooms' },
  { href: '/coordinator/sessions', label: 'Sessions' },
  { href: '/coordinator/draft', label: 'Draft roster' },
  { href: '/coordinator/versions', label: 'Versions' },
  { href: '/coordinator/cancellations', label: 'Cancellations' },
  { href: '/coordinator/changelog', label: 'Change log' },
];

/** Wraps coordinator pages in the role guard and the sidebar shell. */
export default function CoordinatorLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard role="COORDINATOR">
      <AppShell nav={coordinatorNav} rootHref="/coordinator">
        {children}
      </AppShell>
    </RoleGuard>
  );
}
