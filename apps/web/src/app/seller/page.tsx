'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Badge, Button, Card, EmptyState } from '@buildmate/ui';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';

interface SellerApp {
  id: string;
  sellerCode: string;
  businessType: string;
  status: string;
  store: { name: string; slug: string; isPublic: boolean } | null;
  organization: { legalName: string; panNumber: string | null; taxRegistrationType: string };
}

export default function SellerHomePage() {
  const { user, isLoading, authFetch } = useAuth();
  const [apps, setApps] = useState<SellerApp[]>([]);
  const [activeSellerId, setActiveSellerId] = useState<string>('');
  const [ordersCount, setOrdersCount] = useState<number | null>(null);
  const [offersCount, setOffersCount] = useState<number | null>(null);
  const [walletAvailable, setWalletAvailable] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Onboarding form
  const [legalName, setLegalName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [businessType, setBusinessType] = useState<'RETAILER' | 'WHOLESALER' | 'DISTRIBUTOR' | 'MANUFACTURER'>('RETAILER');
  const [taxType, setTaxType] = useState<'PAN_ONLY' | 'VAT_REGISTERED'>('PAN_ONLY');

  useEffect(() => {
    if (!user) return;
    authFetch<SellerApp[]>('/sellers/applications/mine')
      .then((res) => {
        setApps(res.data);
        if (res.data[0]) setActiveSellerId(res.data[0].id);
      })
      .catch(() => {});
  }, [user, authFetch]);

  useEffect(() => {
    if (!user || !activeSellerId) return;
    const headers = { 'x-active-seller-id': activeSellerId };
    Promise.all([
      authFetch<unknown[]>('/seller/orders', { headers }).catch(() => null),
      authFetch<unknown[]>('/seller/offers', { headers }).catch(() => null),
      authFetch<{ wallet: { availableBalance: string } | null }>('/seller/finance/summary', { headers }).catch(() => null),
    ]).then(([ordersRes, offersRes, finRes]) => {
      setOrdersCount(ordersRes?.data.length ?? null);
      setOffersCount(offersRes?.data.length ?? null);
      setWalletAvailable(finRes?.data.wallet?.availableBalance ?? null);
    });
  }, [user, activeSellerId, authFetch]);

  async function handleApply(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!user) return;
    try {
      const res = await authFetch<SellerApp>('/sellers/applications', {
        method: 'POST',
        body: JSON.stringify({
          legalName,
          storeName,
          panNumber,
          contactEmail: user.email,
          contactPhone,
          businessType,
          taxRegistrationType: taxType,
        }),
      });
      setApps((prev) => [res.data, ...prev]);
      setActiveSellerId(res.data.id);
      setNotice(`Application ${res.data.sellerCode} created (status: DRAFT).`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to create seller application.');
    }
  }

  async function handleSubmitKyb(sellerId: string) {
    setError(null);
    try {
      await authFetch('/seller/application/submit', {
        method: 'POST',
        headers: { 'x-active-seller-id': sellerId },
      });
      const res = await authFetch<SellerApp[]>('/sellers/applications/mine');
      setApps(res.data);
      setNotice('Application submitted for KYB verification.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Submit failed.');
    }
  }

  if (isLoading) return <div className="text-sm text-slate-600">Loading seller workspace...</div>;
  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          title="Sign in or register as a seller"
          description="Register your hardware shop, upload KYB documents, manage inventory, and track isolated orders."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link href="/login?next=/seller" className="inline-flex h-10 items-center rounded-lg bg-amber-600 px-4 text-sm font-medium text-white hover:bg-amber-700">
                Sign in
              </Link>
              <Link href="/register?role=seller&next=/seller" className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50">
                Register as Seller
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Seller Hub</h1>
        <p className="text-sm text-slate-600">Multi-tenant isolated workspace for {user.email}.</p>
      </div>

      {notice ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div> : null}
      {error ? <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      {apps.length > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <p className="text-xs text-slate-500">Active Offers</p>
              <p className="mt-1 text-2xl font-bold">{offersCount ?? '—'}</p>
            </Card>
            <Card>
              <p className="text-xs text-slate-500">Seller Orders</p>
              <p className="mt-1 text-2xl font-bold">{ordersCount ?? '—'}</p>
            </Card>
            <Card>
              <p className="text-xs text-slate-500">Available Wallet (NPR)</p>
              <p className="mt-1 text-2xl font-bold">{walletAvailable ?? '—'}</p>
            </Card>
          </div>

          <Card>
            <h2 className="font-semibold text-slate-900">My Seller Organizations</h2>
            <div className="mt-4 space-y-3">
              {apps.map((app) => (
                <div key={app.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4">
                  <div>
                    <p className="font-semibold text-slate-900">{app.store?.name ?? app.organization.legalName}</p>
                    <p className="text-xs text-slate-500">
                      {app.sellerCode} · {app.businessType} · {app.organization.taxRegistrationType} · PAN: {app.organization.panNumber}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={app.status === 'APPROVED' ? 'green' : 'amber'}>{app.status}</Badge>
                    {app.status === 'DRAFT' || app.status === 'INFO_REQUESTED' ? (
                      <Button size="sm" onClick={() => void handleSubmitKyb(app.id)}>Submit KYB</Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </>
      ) : null}

      <Card>
        <h2 className="font-semibold text-slate-900">Register a Hardware Business</h2>
        <form onSubmit={(e) => void handleApply(e)} className="mt-4 grid gap-4 sm:grid-cols-2">
          <input required placeholder="Legal business name" value={legalName} onChange={(e) => setLegalName(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
          <input required placeholder="Public store name" value={storeName} onChange={(e) => setStoreName(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
          <input required placeholder="PAN number" value={panNumber} onChange={(e) => setPanNumber(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
          <input required placeholder="Contact phone (+977...)" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
          <select value={businessType} onChange={(e) => setBusinessType(e.target.value as typeof businessType)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
            <option value="RETAILER">Retailer</option>
            <option value="WHOLESALER">Wholesaler</option>
            <option value="DISTRIBUTOR">Distributor</option>
            <option value="MANUFACTURER">Manufacturer</option>
          </select>
          <select value={taxType} onChange={(e) => setTaxType(e.target.value as typeof taxType)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
            <option value="PAN_ONLY">PAN Only (Non-VAT)</option>
            <option value="VAT_REGISTERED">VAT Registered (13%)</option>
          </select>
          <div className="sm:col-span-2">
            <Button type="submit">Create Seller Application</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
