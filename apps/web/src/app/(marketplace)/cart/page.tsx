'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Button, Card, EmptyState } from '@buildmate/ui';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';

interface CartGroup {
  sellerId: string;
  storeName: string;
  taxRegistrationType: string;
  subtotal: string;
  taxTotal: string;
  groupTotal: string;
  items: Array<{
    id: string;
    qtySellingUnit: string;
    unitPrice: string;
    lineSubtotal: string;
    offer: { masterProduct: { name: string }; sellerSku: string; sellingUnitCode: string };
  }>;
}

export default function CartPage() {
  const { user, isLoading: authLoading, authFetch } = useAuth();
  const [groups, setGroups] = useState<CartGroup[]>([]);
  const [grandTotal, setGrandTotal] = useState('0.0000');
  const [paymentProvider, setPaymentProvider] = useState<'PAYBRIDGE' | 'COD' | 'BANK_TRANSFER'>('PAYBRIDGE');
  const [street, setStreet] = useState('');
  const [adminLevel1, setAdminLevel1] = useState('Bagmati');
  const [adminLevel2, setAdminLevel2] = useState('Kathmandu');
  const [adminLevel3, setAdminLevel3] = useState('Kathmandu Metropolitan City');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    authFetch<{ groups: CartGroup[]; grandTotal: string }>('/cart')
      .then((res) => {
        setGroups(res.data.groups);
        setGrandTotal(res.data.grandTotal);
      })
      .catch(() => setError('Unable to load cart.'));
  }, [user, authFetch]);

  async function handleCheckout(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch<{ purchaseNumber: string; sellerOrders: unknown[] }>('/checkout', {
        method: 'POST',
        headers: { 'idempotency-key': crypto.randomUUID() },
        body: JSON.stringify({
          paymentProvider,
          shippingAddress: { countryCode: 'NP', adminLevel1, adminLevel2, adminLevel3, street },
        }),
      });
      setGroups([]);
      setGrandTotal('0.0000');
      setNotice(`Order placed: ${res.data.purchaseNumber} (${res.data.sellerOrders.length} seller order(s)).`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Checkout failed.');
    }
  }

  if (authLoading) return <div className="mx-auto max-w-4xl p-8 text-sm text-slate-600">Loading...</div>;
  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <EmptyState
          title="Sign in to view your cart"
          description="Your multi-seller cart groups items by store with live tax calculation and split-order checkout."
          action={<Link href="/login" className="inline-flex h-10 items-center rounded-lg bg-amber-600 px-4 text-sm font-medium text-white">Sign in</Link>}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-slate-900">Multi-Seller Cart &amp; Checkout</h1>
      {notice ? <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div> : null}
      {error ? <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div> : null}

      {groups.length === 0 ? (
        <div className="mt-8">
          <EmptyState title="Your cart is empty" description="Browse the hardware catalog to add offers from one or more sellers." action={<Link href="/search" className="inline-flex h-10 items-center rounded-lg bg-amber-600 px-4 text-sm font-medium text-white">Browse Catalog</Link>} />
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {groups.map((g) => (
              <Card key={g.sellerId}>
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="font-semibold text-slate-900">{g.storeName}</h2>
                  <span className="text-xs text-slate-500">{g.taxRegistrationType}</span>
                </div>
                <ul className="mt-3 divide-y divide-slate-100 text-sm">
                  {g.items.map((item) => (
                    <li key={item.id} className="flex justify-between py-2">
                      <span>{item.offer.masterProduct.name} × {item.qtySellingUnit} {item.offer.sellingUnitCode}</span>
                      <span className="font-medium">NPR {Number(item.lineSubtotal).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 border-t border-slate-100 pt-2 text-right text-sm font-semibold">
                  Seller Subtotal + Tax: NPR {Number(g.groupTotal).toLocaleString()}
                </div>
              </Card>
            ))}
          </div>

          <Card>
            <h2 className="font-semibold text-slate-900">Checkout</h2>
            <p className="mt-1 text-lg font-bold">Total: NPR {Number(grandTotal).toLocaleString()}</p>
            <form onSubmit={(e) => void handleCheckout(e)} className="mt-4 space-y-3">
              <select value={paymentProvider} onChange={(e) => setPaymentProvider(e.target.value as 'PAYBRIDGE' | 'COD' | 'BANK_TRANSFER')} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
                <option value="PAYBRIDGE">PayBridgeNP (eSewa / Khalti / Fonepay)</option>
                <option value="COD">Cash on Delivery</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </select>
              <input required placeholder="Province" value={adminLevel1} onChange={(e) => setAdminLevel1(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
              <input required placeholder="District" value={adminLevel2} onChange={(e) => setAdminLevel2(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
              <input required placeholder="Municipality" value={adminLevel3} onChange={(e) => setAdminLevel3(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
              <input required placeholder="Tole / Street" value={street} onChange={(e) => setStreet(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
              <Button type="submit" className="w-full">Place Split Order</Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
