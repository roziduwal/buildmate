'use client';

import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, EmptyState, Skeleton } from '@buildmate/ui';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';

interface SubmissionRow {
  id: string;
  submissionType: string;
  status: string;
  payloadJson: Record<string, unknown>;
  duplicateCandidatesJson: Array<{ productCode: string; name: string }> | null;
  seller: { sellerCode: string; store: { name: string } | null };
  createdAt: string;
}

export default function AdminModerationPage() {
  const { authFetch, accessToken } = useAuth();
  const [items, setItems] = useState<SubmissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await authFetch<SubmissionRow[]>('/admin/product-submissions');
      setItems(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load submissions.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, accessToken]);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    authFetch<SubmissionRow[]>('/admin/product-submissions')
      .then((res) => {
        if (active) setItems(res.data);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiClientError ? err.message : 'Unable to load submissions.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authFetch, accessToken]);

  async function moderate(id: string, decision: 'APPROVED' | 'CHANGES_REQUESTED' | 'REJECTED') {
    setError(null);
    setNotice(null);
    try {
      await authFetch(`/admin/product-submissions/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes: `Moderated as ${decision}.` }),
      });
      setNotice(`Submission updated to ${decision}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Moderation failed.');
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Product Moderation Queue</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review seller-submitted new master products and edit requests with duplicate detection.
        </p>
      </div>

      {notice ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div> : null}
      {error ? <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      {loading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : items.length === 0 ? (
        <EmptyState
          title="Moderation queue is clear"
          description="When sellers propose new master products or spec changes, they appear here for review."
        />
      ) : (
        <div className="space-y-4">
          {items.map((sub) => (
            <Card key={sub.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone="blue">{sub.submissionType}</Badge>
                    <Badge tone="amber">{sub.status}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    From {sub.seller.store?.name ?? sub.seller.sellerCode}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => void moderate(sub.id, 'APPROVED')}>Approve</Button>
                  <Button size="sm" variant="outline" onClick={() => void moderate(sub.id, 'CHANGES_REQUESTED')}>Request Changes</Button>
                  <Button size="sm" variant="danger" onClick={() => void moderate(sub.id, 'REJECTED')}>Reject</Button>
                </div>
              </div>
              <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                {JSON.stringify(sub.payloadJson, null, 2)}
              </pre>
              {sub.duplicateCandidatesJson && sub.duplicateCandidatesJson.length > 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                  Possible duplicates:{' '}
                  {sub.duplicateCandidatesJson.map((d) => `${d.productCode} (${d.name})`).join(', ')}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
