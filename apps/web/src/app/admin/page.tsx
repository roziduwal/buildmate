'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Boxes,
  ClipboardCheck,
  FileSearch,
  Percent,
  Scale,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react';
import { Badge, Card, Skeleton } from '@buildmate/ui';
import { useAuth } from '@/lib/auth-client';

interface OverviewStats {
  sellersTotal: number;
  sellersPending: number;
  usersTotal: number;
  pendingSubmissions: number;
  openDisputes: number;
  commissionRules: number;
  recentAuditLogs: number;
  parentCategories: number;
  brands: number;
}

export default function AdminOverviewPage() {
  const { authFetch, accessToken } = useAuth();
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;

    Promise.all([
      authFetch<Array<{ status: string }>>('/admin/sellers?limit=100').catch(() => null),
      authFetch<unknown[]>('/admin/users?limit=1').catch(() => null),
      authFetch<unknown[]>('/admin/product-submissions').catch(() => null),
      authFetch<Array<{ status: string }>>('/admin/disputes').catch(() => null),
      authFetch<unknown[]>('/admin/commissions').catch(() => null),
      authFetch<unknown[]>('/admin/audit-logs?limit=20').catch(() => null),
      authFetch<unknown[]>('/categories/tree').catch(() => null),
      authFetch<unknown[]>('/brands').catch(() => null),
    ])
      .then(([sellers, users, subs, disputes, comms, audits, cats, brands]) => {
        if (!active) return;
        const sellerList = sellers?.data ?? [];
        const disputeList = disputes?.data ?? [];
        setStats({
          sellersTotal: (sellers?.meta as { total?: number } | undefined)?.total ?? sellerList.length,
          sellersPending: sellerList.filter((s) =>
            ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'].includes(s.status),
          ).length,
          usersTotal: (users?.meta as { total?: number } | undefined)?.total ?? 0,
          pendingSubmissions: subs?.data.length ?? 0,
          openDisputes: disputeList.filter((d) =>
            ['OPEN', 'AWAITING_RESPONSE', 'UNDER_REVIEW'].includes(d.status),
          ).length,
          commissionRules: comms?.data.length ?? 0,
          recentAuditLogs: audits?.data.length ?? 0,
          parentCategories: cats?.data.length ?? 0,
          brands: brands?.data.length ?? 0,
        });
      })
      .catch(() => {
        if (active) setError('Unable to load platform overview metrics.');
      });

    return () => {
      active = false;
    };
  }, [authFetch, accessToken]);

  const cards = stats
    ? [
        {
          href: '/admin/sellers',
          label: 'Sellers',
          value: stats.sellersTotal,
          sub: `${stats.sellersPending} pending KYB`,
          icon: Store,
          tone: stats.sellersPending > 0 ? ('amber' as const) : ('green' as const),
        },
        {
          href: '/admin/users',
          label: 'Registered Users',
          value: stats.usersTotal,
          sub: 'Active & pending accounts',
          icon: Users,
          tone: 'blue' as const,
        },
        {
          href: '/admin/moderation',
          label: 'Product Submissions',
          value: stats.pendingSubmissions,
          sub: 'Awaiting moderation',
          icon: ClipboardCheck,
          tone: stats.pendingSubmissions > 0 ? ('amber' as const) : ('neutral' as const),
        },
        {
          href: '/admin/disputes',
          label: 'Open Disputes',
          value: stats.openDisputes,
          sub: 'Require mediation',
          icon: Scale,
          tone: stats.openDisputes > 0 ? ('red' as const) : ('green' as const),
        },
        {
          href: '/admin/catalogue',
          label: 'Parent Categories',
          value: stats.parentCategories,
          sub: `${stats.brands} verified/active brands`,
          icon: Boxes,
          tone: 'neutral' as const,
        },
        {
          href: '/admin/commissions',
          label: 'Commission Rules',
          value: stats.commissionRules,
          sub: 'Seller > Category > Default',
          icon: Percent,
          tone: 'neutral' as const,
        },
        {
          href: '/admin/roles',
          label: 'Roles & Permissions',
          value: 20,
          sub: 'RBAC matrix management',
          icon: ShieldCheck,
          tone: 'neutral' as const,
        },
        {
          href: '/admin/audit-logs',
          label: 'Audit Trail',
          value: stats.recentAuditLogs,
          sub: 'Latest events loaded',
          icon: FileSearch,
          tone: 'neutral' as const,
        },
      ]
    : [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Platform Overview</h1>
        <p className="mt-1 text-sm text-slate-600">
          Live operational snapshot across sellers, users, catalogue moderation, finance, and trust.
        </p>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {!stats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Skeleton key={idx} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <Link key={card.href} href={card.href} className="group">
                <Card className="h-full transition-colors group-hover:border-amber-400">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-amber-50 group-hover:text-amber-700">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <Badge tone={card.tone}>{card.label}</Badge>
                  </div>
                  <p className="mt-4 text-2xl font-bold text-slate-900">{card.value}</p>
                  <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
