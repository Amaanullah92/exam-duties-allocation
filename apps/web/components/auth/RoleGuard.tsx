'use client';

// Client-side route guard: sends logged-out users to /login and the wrong role to its own home.
// Only for user experience; the API still refuses requests from the wrong role with 403.
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Spinner } from '@/components/ui';
import { homeFor, useAuth, type Role } from '@/lib/auth';

/** Shows children only when the logged-in user has the given role. */
export function RoleGuard({ role, children }: { role: Role; children: React.ReactNode }) {
  const { user, status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === 'anonymous') router.replace('/login');
    else if (user && user.role !== role) router.replace(homeFor(user.role));
  }, [status, user, role, router]);

  // Show a loader, not the page, until the redirect happens, so protected screens never flash.
  if (status !== 'authenticated' || user?.role !== role) {
    return <FullPageLoader />;
  }
  return <>{children}</>;
}

/** Centered spinner used while the session is being checked. */
export function FullPageLoader() {
  return (
    <div
      className="flex min-h-screen items-center justify-center text-indigo-600"
      aria-label="Loading"
    >
      <Spinner className="size-6" />
    </div>
  );
}
