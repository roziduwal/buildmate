'use client';

import { useCallback, useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Skeleton } from '@buildmate/ui';
import { ApiClientError, getApiBaseUrl } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';

interface VerificationDoc {
  id: string;
  docType: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
}

interface SellerQueueItem {
  id: string;
  sellerCode: string;
  businessType: string;
  status: string;
  organization: {
    legalName: string;
    panNumber: string | null;
    taxRegistrationType: string;
    verificationDocuments: VerificationDoc[];
  };
  store: { name: string; slug: string; isPublic: boolean } | null;
}

const STATUS_FILTERS = [
  'ALL',
  'SUBMITTED',
  'UNDER_REVIEW',
  'INFO_REQUESTED',
  'APPROVED',
  'SUSPENDED',
  'REJECTED',
  'DRAFT',
] as const;

export default function AdminSellersPage() {
  const { authFetch, accessToken } = useAuth();
  const [sellers, setSellers] = useState<SellerQueueItem[]>([]);
  const [filter, setFilter] = useState<string>('ALL');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSellers = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const qs = filter === 'ALL' ? '' : `?status=${filter}`;
      const res = await authFetch<SellerQueueItem[]>(`/admin/sellers${qs}`);
      setSellers(res.data);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load sellers.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, accessToken, filter]);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    const qs = filter === 'ALL' ? '' : `?status=${filter}`;
    authFetch<SellerQueueItem[]>(`/admin/sellers${qs}`)
      .then((res) => {
        if (!active) return;
        setSellers(res.data);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiClientError ? err.message : 'Unable to load sellers.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authFetch, accessToken, filter]);

  async function review(
    sellerId: string,
    decision: 'UNDER_REVIEW' | 'INFO_REQUESTED' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'REACTIVATED',
  ) {
    setError(null);
    setNotice(null);
    try {
      await authFetch(`/admin/sellers/${sellerId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          notes: notesById[sellerId]?.trim() || `Decision: ${decision} via Admin Console.`,
        }),
      });
      setNotice(`Seller updated to ${decision}.`);
      await loadSellers();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Action failed.');
    }
  }

  async function openSignedDoc(docId: string) {
    setError(null);
    try {
      const res = await authFetch<{ url: string }>(`/admin/documents/${docId}/signed-url`);
      const apiOrigin = new URL(getApiBaseUrl()).origin;
      window.open(`${apiOrigin}${res.data.url}`, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to open document.');
    }
  }

  async function settleSeller(sellerId: string) {
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch<{ settlementNumber: string; netPayoutAmount: string }>(
        `/admin/settlements/generate/${sellerId}`,
        { method: 'POST' },
      );
      setNotice(
        `Settlement ${res.data.settlementNumber} paid (NPR ${res.data.netPayoutAmount}).`,
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to generate settlement.');
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Sellers &amp; KYB Verification</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review applications, inspect private KYB documents (audit-logged), suspend/reactivate
          stores, and trigger settlements.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((s) => (
          <Button
            key={s}
            size="sm"
            variant={filter === s ? 'primary' : 'outline'}
            onClick={() => setFilter(s)}
          >
            {s}
          </Button>
        ))}
      </div>

      {notice ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {loading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : sellers.length === 0 ? (
        <EmptyState
          title="No sellers match this filter"
          description="Try switching the status filter or wait for new hardware shop applications."
        />
      ) : (
        <div className="space-y-4">
          {sellers.map((seller) => {
            const docs = seller.organization.verificationDocuments ?? [];
            return (
              <Card key={seller.id} className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold text-slate-900">
                        {seller.store?.name ?? seller.organization.legalName}
                      </h2>
                      <Badge
                        tone={
                          seller.status === 'APPROVED'
                            ? 'green'
                            : seller.status === 'REJECTED' || seller.status === 'SUSPENDED'
                              ? 'red'
                              : 'amber'
                        }
                      >
                        {seller.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {seller.sellerCode} · Legal: {seller.organization.legalName} ·{' '}
                      {seller.businessType} · {seller.organization.taxRegistrationType} · PAN:{' '}
                      {seller.organization.panNumber ?? 'N/A'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {seller.status !== 'APPROVED' && seller.status !== 'SUSPENDED' ? (
                      <>
                        <Button size="sm" onClick={() => void review(seller.id, 'APPROVED')}>
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void review(seller.id, 'INFO_REQUESTED')}
                        >
                          Request Info
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => void review(seller.id, 'REJECTED')}
                        >
                          Reject
                        </Button>
                      </>
                    ) : null}

                    {seller.status === 'APPROVED' ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void settleSeller(seller.id)}
                        >
                          Settle Payout
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => void review(seller.id, 'SUSPENDED')}
                        >
                          Suspend
                        </Button>
                      </>
                    ) : null}

                    {seller.status === 'SUSPENDED' ? (
                      <Button size="sm" onClick={() => void review(seller.id, 'REACTIVATED')}>
                        Reactivate
                      </Button>
                    ) : null}
                  </div>
                </div>

                {docs.length > 0 ? (
                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    {docs.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => void openSignedDoc(doc.id)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <FileText className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                        {doc.docType}: {doc.originalName}
                      </button>
                    ))}
                  </div>
                ) : null}

                <input
                  placeholder="Optional review note (saved in verification history & audit log)"
                  value={notesById[seller.id] ?? ''}
                  onChange={(e) => setNotesById((prev) => ({ ...prev, [seller.id]: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-amber-500 focus:outline-none"
                />
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
