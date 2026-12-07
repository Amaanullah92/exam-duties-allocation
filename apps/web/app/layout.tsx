// Root layout: global styles and the auth provider around every page.
import type { Metadata } from 'next';
import { AuthProvider } from '@/lib/auth';
import './globals.css';

/** Browser tab title and description for every page. */
export const metadata: Metadata = {
  title: 'Exam Duties Allocation System',
  description: 'Invigilation duty allocation and rosters',
};

/** Wraps all pages; AuthProvider loads the logged-in user once for the whole app. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
