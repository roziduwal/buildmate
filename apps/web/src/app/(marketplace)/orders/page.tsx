'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge, Card, EmptyState } from '@buildmate/ui';
import { useAuth } from '@/lib/auth-client';

interface PurchaseRow {
  id: string;
  purchaseNumber: string;
  grandTotal: string;
  paymentProvider: string;
  paymentStatus: string;
  createdAt: string;
  sellerOrders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    grandTotal: string;
    seller: { store: { name: string } | null; sellerCode: string };
  }>;
}

export default function OrdersPage() {
  const { user, isLoading, authFetch } = useAuth();
  const [orders, setOrders] = useState<PurchaseRow[]>([]);

  useEffect(() => {
    if (!user) return;
    authFetch<PurchaseRow[]>('/orders')
      .then((res) => setOrders(res.data))
      .catch(() => {});
  }, [user, authFetch]);

  if (isLoading) return <div className="mx-auto max-w-4xl p-8 text-sm">Loading...</div>;
  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <EmptyState title="Sign in to view your orders" description="Track seller-wise orders, shipments, and payment status." action={<Link href="/login" className="inline-flex h-10 items-center rounded-lg bg-amber-600 px-4 text-sm font-medium text-white">Sign in</Link>} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-slate-900">My Orders</h1>
      <div className="mt-6 space-y-4">
        {orders.length === 0 ? (
          <EmptyState title="No orders yet" description="Orders placed through checkout will appear here grouped by purchase and seller." />
        ) : (
          orders.map((p) => (
            <Card key={p.id}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="font-mono text-sm font-semibold">{p.purchaseNumber}</p>
                  <p className="text-xs text-slate-500">{p.paymentProvider} · {p.paymentStatus}</p>
                </div>
                <p className="font-bold">NPR {Number(p.grandTotal).toLocaleString()}</p>
              </div>
              <div className="mt-3 space-y-2">
                {p.sellerOrders.map((so) => (
                  <div key={so.id} className="flex items-center justify-between rounded bg-slate-50 px-3 py-2 text-sm">
                    <span>{so.orderNumber} — {so.seller.store?.name ?? so.seller.sellerCode}</span>
                    <div className="flex items-center gap-3">
                      <Badge>{so.status}</Badge>
                      <span className="font-medium">NPR {Number(so.grandTotal).toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
