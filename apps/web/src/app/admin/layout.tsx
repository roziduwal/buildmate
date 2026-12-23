'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Boxes,
  ClipboardCheck,
  FileSearch,
  Globe,
  LayoutDashboard,
  Percent,
  Scale,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react';
import { cn } from '@buildmate/ui';
import { BrandMark } from '@/components/brand-mark';
import { HeaderAuth } from '@/components/header-auth';
import { AdminGuard } from '@/components/admin/admin-guard';

const navGroups = [
  {
    label: 'Core',
    items: [
      { href: '/admin', label: 'Overview', icon: LayoutDashboard },
      { href: '/admin/sellers', label: 'Sellers & KYB', icon: Store },
      { href: '/admin/users', label: 'Users', icon: Users },
      { href: '/admin/roles', label: 'Roles & Permissions', icon: ShieldCheck },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { href: '/admin/catalogue', label: 'Master Catalogue', icon: Boxes },
      { href: '/admin/moderation', label: 'Product Moderation', icon: ClipboardCheck },
    ],
  },
  {
    label: 'Finance & Trust',
    items: [
      { href: '/admin/commissions', label: 'Commissions', icon: Percent },
      { href: '/admin/disputes', label: 'Disputes', icon: Scale },
    ],
  },
  {
    label: 'Platform',
    items: [
      { href: '/admin/audit-logs', label: 'Audit Logs', icon: FileSearch },
      { href: '/admin/regions', label: 'Regions & Tax', icon: Globe },
    ],
  },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:flex lg:flex-col">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <BrandMark />
        </div>
        <nav aria-label="Admin navigation" className="flex-1 space-y-6 overflow-y-auto p-4">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className="px-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                {group.label}
              </p>
              <ul className="mt-2 space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/admin'
                      ? pathname === '/admin'
                      : pathname.startsWith(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                          active
                            ? 'bg-amber-50 text-amber-800'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          <Link href="/" className="hover:text-amber-700">
            ← Back to Marketplace
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
              Platform Admin
            </span>
            <Link href="/" className="text-xs text-slate-500 hover:text-amber-700 lg:hidden">
              Marketplace
            </Link>
          </div>
          <HeaderAuth />
        </header>

        {/* Mobile horizontal nav */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
          {navGroups.flatMap((g) => g.items).map((item) => {
            const active =
              item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'shrink-0 rounded-md px-2.5 py-1 text-xs font-medium',
                  active ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        <main className="flex-1 p-6 lg:p-8">
          <AdminGuard>{children}</AdminGuard>
        </main>
      </div>
    </div>
  );
}
