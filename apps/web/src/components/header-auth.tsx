'use client';

import Link from 'next/link';
import { LogOut, User } from 'lucide-react';
import { Button } from '@buildmate/ui';
import { useAuth } from '@/lib/auth-client';

export function HeaderAuth() {
  const { user, isLoading, logout } = useAuth();

  if (isLoading) {
    return <div className="h-9 w-28 animate-pulse rounded-lg bg-slate-100" aria-hidden="true" />;
  }

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/login"
          className="inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          Sign in
        </Link>
        <Link
          href="/register"
          className="inline-flex h-9 items-center rounded-lg bg-amber-600 px-3.5 text-sm font-medium text-white hover:bg-amber-700"
        >
          Create account
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <div className="hidden items-center gap-2 text-sm text-slate-700 sm:flex">
        <User className="h-4 w-4 text-slate-500" aria-hidden="true" />
        <span className="max-w-[160px] truncate font-medium">{user.fullName}</span>
      </div>
      <Button variant="outline" size="sm" onClick={() => void logout()}>
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        Sign out
      </Button>
    </div>
  );
}
