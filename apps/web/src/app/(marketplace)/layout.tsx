import Link from 'next/link';
import { MarketplaceHeader } from '@/components/marketplace-header';

export default function MarketplaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <MarketplaceHeader />

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>BuildMate — Verified Hardware &amp; Construction Materials Marketplace</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/search" className="hover:text-amber-700">
              Catalog
            </Link>
            <Link href="/calculators" className="hover:text-amber-700">
              Calculators
            </Link>
            <Link href="/seller" className="hover:text-amber-700">
              Sell on BuildMate
            </Link>
            <Link href="/supplier" className="hover:text-amber-700">
              Supplier Partnerships
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
