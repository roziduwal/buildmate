'use client';

import Link from 'next/link';
import { BrandMark } from '@/components/brand-mark';
import { HeaderAuth } from '@/components/header-auth';
import { useAuth } from '@/lib/auth-client';
import {
  canAccessPos,
  isPlatformUser,
  isSellerMember,
  isSupplierMember,
} from '@/lib/role-routing';

export function MarketplaceHeader() {
  const { user } = useAuth();

  const showSeller = isSellerMember(user);
  const showPos = canAccessPos(user);
  const showSupplier = isSupplierMember(user);
  const showAdmin = isPlatformUser(user);

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <BrandMark />

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-5 text-sm font-medium text-slate-600 lg:flex"
        >
          <Link href="/search" className="transition-colors hover:text-amber-700">
            Catalog
          </Link>
          <Link href="/calculators" className="transition-colors hover:text-amber-700">
            Calculators
          </Link>

          {user ? (
            <>
              <Link href="/cart" className="transition-colors hover:text-amber-700">
                Cart
              </Link>
              <Link href="/orders" className="transition-colors hover:text-amber-700">
                Orders
              </Link>
            </>
          ) : (
            <Link href="/seller" className="transition-colors hover:text-amber-700">
              Sell on BuildMate
            </Link>
          )}

          {showSeller ? (
            <Link
              href="/seller"
              className="rounded-md bg-amber-50 px-2.5 py-1 text-amber-800 transition-colors hover:bg-amber-100"
            >
              Seller Hub
            </Link>
          ) : null}

          {showPos ? (
            <Link
              href="/pos"
              className="transition-colors hover:text-amber-700"
            >
              POS
            </Link>
          ) : null}

          {showSupplier ? (
            <Link
              href="/supplier"
              className="transition-colors hover:text-amber-700"
            >
              Supplier Portal
            </Link>
          ) : null}

          {showAdmin ? (
            <Link
              href="/admin"
              className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              Admin Console
            </Link>
          ) : null}
        </nav>

        <HeaderAuth />
      </div>
    </header>
  );
}
