'use client';

// Layout for every staff page: only staff get in, with live updates and the staff sidebar.
import { RoleGuard } from '@/components/auth/RoleGuard';
import { AppShell, type NavItem } from '@/components/layout/AppShell';
import { StaffLiveProvider, useStaffLive } from './_components/StaffLiveProvider';

/** Wraps staff pages in the role guard, the live connection and the sidebar shell. */
export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard role="STAFF">
      <StaffLiveProvider>
        <StaffShell>{children}</StaffShell>
      </StaffLiveProvider>
    </RoleGuard>
  );
}

/** The sidebar shell with the unread count on the Notifications link. */
function StaffShell({ children }: { children: React.ReactNode }) {
  const { unreadCount } = useStaffLive();
  const staffNav: NavItem[] = [
    { href: '/staff', label: 'My duties' },
    { href: '/staff/requests', label: 'My requests' },
    { href: '/staff/notifications', label: 'Notifications', badge: unreadCount },
  ];
  return (
    <AppShell nav={staffNav} rootHref="/staff">
      {children}
    </AppShell>
  );
}
