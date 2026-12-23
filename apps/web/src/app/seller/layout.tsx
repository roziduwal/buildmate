import Link from 'next/link';
import { BrandMark } from '@/components/brand-mark';

const sellerNav = [
  'Dashboard',
  'Products & Offers',
  'Inventory & Warehouses',
  'Branches',
  'Orders & Delivery',
  'Quotations',
  'Procurement',
  'Finance & Settlements',
  'Staff',
  'Settings',
];

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-5 lg:block">
        <BrandMark />
        <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Seller Organization
        </p>
        <ul className="mt-3 space-y-1 text-sm text-slate-600">
          {sellerNav.map((item) => (
            <li key={item} className="rounded-md px-2.5 py-1.5">
              {item}
            </li>
          ))}
        </ul>
        <div className="mt-8 border-t border-slate-200 pt-4 text-xs text-slate-500">
          <Link href="/" className="hover:text-amber-700">
            ← Back to Marketplace
          </Link>
        </div>
      </aside>
      <main className="flex-1 p-6 lg:p-10">{children}</main>
    </div>
  );
}
