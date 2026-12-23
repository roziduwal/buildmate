'use client';

import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, EmptyState, Skeleton } from '@buildmate/ui';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';

interface DisputeRow {
  id: string;
  caseNumber: string;
  reason: string;
  description: string;
  status: string;
  resolution: string | null;
  sellerOrder: { orderNumber: string; grandTotal: string; status: string };
  seller: { sellerCode: string; store: { name: string } | null };
  openedBy: { fullName: string; email: string };
}

export default function AdminDisputesPage() {
  const { authFetch, accessToken } = useAuth();
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await authFetch<DisputeRow[]>('/admin/disputes');
      setDisputes(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load disputes.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, accessToken]);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    authFetch<DisputeRow[]>('/admin/disputes')
      .then((res) => {
        if (active) setDisputes(res.data);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiClientError ? err.message : 'Unable to load disputes.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authFetch, accessToken]);

  async function resolve(
    id: string,
    resolution: 'FULL_REFUND' | 'PARTIAL_REFUND' | 'REPLACEMENT' | 'DISMISS_RELEASE_TO_SELLER',
  ) {
    setError(null);
    setNotice(null);
    try {
      await authFetch(`/admin/disputes/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          resolution,
          resolutionNote: `Resolved as ${resolution} via Admin Console.`,
        }),
      });
      setNotice(`Dispute resolved: ${resolution}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to resolve dispute.');
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Disputes Resolution</h1>
        <p className="mt-1 text-sm text-slate-600">
          Mediate missing/damaged/non-delivery claims. Open disputes automatically hold seller
          clearing payouts.
        </p>
      </div>

      {notice ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div> : null}
      {error ? <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      {loading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : disputes.length === 0 ? (
        <EmptyState
          title="No disputes open"
          description="Customer and seller complaints will appear here for mediation and payout resolution."
        />
      ) : (
        <div className="space-y-4">
          {disputes.map((d) => (
            <Card key={d.id} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold">{d.caseNumber}</span>
                    <Badge tone={d.status === 'RESOLVED' ? 'green' : 'red'}>{d.status}</Badge>
                    <Badge>{d.reason}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Order {d.sellerOrder.orderNumber} (NPR {d.sellerOrder.grandTotal}) · Seller:{' '}
                    {d.seller.store?.name ?? d.seller.sellerCode} · Opened by {d.openedBy.fullName}
                  </p>
                </div>
                {d.status !== 'RESOLVED' ? (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="danger" onClick={() => void resolve(d.id, 'FULL_REFUND')}>Full Refund</Button>
                    <Button size="sm" variant="outline" onClick={() => void resolve(d.id, 'REPLACEMENT')}>Replacement</Button>
                    <Button size="sm" onClick={() => void resolve(d.id, 'DISMISS_RELEASE_TO_SELLER')}>Release to Seller</Button>
                  </div>
                ) : (
                  <Badge tone="green">Resolution: {d.resolution}</Badge>
                )}
              </div>
              <p className="text-sm text-slate-700">{d.description}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
