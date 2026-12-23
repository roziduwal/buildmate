'use client';

import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { EmptyState } from '@buildmate/ui';
import { useAuth } from '@/lib/auth-client';
import { isPlatformUser } from '@/lib/role-routing';

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { user, accessToken, isLoading } = useAuth();

  if (isLoading) {
    return <div className="p-8 text-sm text-slate-600">Loading admin workspace...</div>;
  }

  if (!user || !accessToken) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <EmptyState
          icon={<ShieldAlert className="h-10 w-10 text-amber-600" aria-hidden="true" />}
          title="Admin sign-in required"
          description="Sign in with a Platform Administration account to access BuildMate operations."
          action={
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-lg bg-amber-600 px-4 text-sm font-medium text-white hover:bg-amber-700"
            >
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  if (!isPlatformUser(user)) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <EmptyState
          icon={<ShieldAlert className="h-10 w-10 text-red-500" aria-hidden="true" />}
          title="Access restricted"
          description="Your account does not hold a Platform Administration role. Backend APIs also enforce this restriction."
          action={
            <Link
              href="/"
              className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Return to Marketplace
            </Link>
          }
        />
      </div>
    );
  }

  return <>{children}</>;
}
