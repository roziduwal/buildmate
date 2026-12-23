import Link from 'next/link';
import { Truck } from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';
import { EmptyState } from '@buildmate/ui';

export default function SupplierPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6">
        <BrandMark />
        <Link href="/" className="text-sm text-slate-600 hover:text-amber-700">
          ← Back to Marketplace
        </Link>
      </header>
      <main className="mx-auto max-w-4xl p-6 lg:p-10">
        <h1 className="text-2xl font-bold text-slate-900">Supplier Portal</h1>
        <p className="mt-1 text-sm text-slate-600">
          Dedicated wholesale workspace for manufacturers, wholesalers, and distributors.
        </p>
        <div className="mt-8">
          <EmptyState
            icon={<Truck className="h-10 w-10" aria-hidden="true" />}
            title="Supplier portal shell ready"
            description="Wholesale catalogues, retailer RFQs, purchase orders, GRN dispatch, invoices, and receivables will be implemented in Phase 14."
          />
        </div>
      </main>
    </div>
  );
}
