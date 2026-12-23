import Link from 'next/link';
import { ScanBarcode } from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';
import { EmptyState } from '@buildmate/ui';

export default function PosPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-900 text-white">
      <header className="flex h-14 items-center justify-between border-b border-slate-800 px-6">
        <div className="flex items-center gap-4">
          <BrandMark tone="dark" />
          <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium text-amber-400">
            POS Terminal
          </span>
        </div>
        <Link href="/seller" className="text-sm text-slate-300 hover:text-white">
          Exit to Seller Hub
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-xl rounded-xl bg-white p-1 text-slate-900">
          <EmptyState
            icon={<ScanBarcode className="h-10 w-10" aria-hidden="true" />}
            title="POS terminal shell ready"
            description="Barcode scanning, register shifts, split payments, thermal receipt printing, and real-time online inventory synchronization will be implemented in Phase 11."
          />
        </div>
      </main>
    </div>
  );
}
