'use client';

// Start page: sends the visitor to login, or to the home page for their role.
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { FullPageLoader } from '@/components/auth/RoleGuard';
import { homeFor, useAuth } from '@/lib/auth';

/** Redirects based on the current session; shows a loader while it is checked. */
export default function HomePage() {
  const router = useRouter();
  const { user, status } = useAuth();

  useEffect(() => {
    if (status === 'anonymous') router.replace('/login');
    else if (status === 'authenticated' && user) router.replace(homeFor(user.role));
  }, [status, user, router]);

  return <FullPageLoader />;
}
