import Link from 'next/link';
import { ShieldCheck, Store, Truck } from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-slate-900 p-12 text-white lg:flex">
        <div className="inline-flex w-fit rounded-xl bg-white px-4 py-2.5">
          <BrandMark />
        </div>
        <div className="max-w-md space-y-6">
          <h1 className="text-3xl font-bold leading-tight">
            Trusted commerce for hardware shops, builders, and suppliers.
          </h1>
          <ul className="space-y-4 text-sm text-slate-300">
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
              <span>Verified businesses, standardized product specifications, and strict tenant isolation.</span>
            </li>
            <li className="flex items-start gap-3">
              <Store className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
              <span>Unified inventory connecting online marketplace orders and physical shop POS billing.</span>
            </li>
            <li className="flex items-start gap-3">
              <Truck className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
              <span>Bulk RFQs, multi-seller comparisons, and seller-managed site delivery.</span>
            </li>
          </ul>
        </div>
        <p className="text-xs text-slate-400">
          BuildMate · Nepal Launch (NPR) ·{' '}
          <Link href="/" className="underline hover:text-white">
            Back to marketplace
          </Link>
        </p>
      </div>

      <div className="flex flex-col justify-center bg-slate-50 px-6 py-12 sm:px-12">
        <div className="mb-8 flex justify-center lg:hidden">
          <BrandMark />
        </div>
        <div className="mx-auto w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
