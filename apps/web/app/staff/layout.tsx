// Layout for every staff page: only staff get in, with the staff sidebar.
import { RoleGuard } from '@/components/auth/RoleGuard';
import { AppShell, type NavItem } from '@/components/layout/AppShell';

const staffNav: NavItem[] = [
  { href: '/staff', label: 'My duties' },
  { href: '/staff/notifications', label: 'Notifications' },
];

/** Wraps staff pages in the role guard and the sidebar shell. */
export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard role="STAFF">
      <AppShell nav={staffNav} rootHref="/staff">
        {children}
      </AppShell>
    </RoleGuard>
  );
}
