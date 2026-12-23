'use client';

import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, EmptyState, Skeleton } from '@buildmate/ui';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorRole: string | null;
  requestId: string | null;
  createdAt: string;
  afterJson: unknown;
}

export default function AdminAuditLogsPage() {
  const { authFetch, accessToken } = useAuth();
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '50' });
      if (actionFilter.trim()) qs.set('action', actionFilter.trim());
      const res = await authFetch<AuditRow[]>(`/admin/audit-logs?${qs.toString()}`);
      setLogs(res.data);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, accessToken, actionFilter]);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    const qs = new URLSearchParams({ limit: '50' });
    if (actionFilter.trim()) qs.set('action', actionFilter.trim());
    authFetch<AuditRow[]>(`/admin/audit-logs?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setLogs(res.data);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiClientError ? err.message : 'Unable to load audit logs.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authFetch, accessToken, actionFilter]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Forensic Audit Logs</h1>
        <p className="mt-1 text-sm text-slate-600">
          Immutable append-only trail of auth, KYB, RBAC, catalogue, order, and finance events.
        </p>
      </div>

      <div className="flex gap-3">
        <input
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          placeholder="Exact action filter (e.g. auth.login_succeeded, kyb.seller_reviewed)"
          className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        />
        <Button onClick={() => void load()}>Filter</Button>
      </div>

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      {loading ? (
        <Skeleton className="h-48 w-full rounded-xl" />
      ) : logs.length === 0 ? (
        <EmptyState title="No audit events found" description="Try clearing the action filter." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Actor Role</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-500">
                    {new Date(row.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <Badge>{row.action}</Badge>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-700">
                    {row.entityType}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{row.actorRole ?? '—'}</td>
                  <td className="max-w-xs truncate px-4 py-3 font-mono text-slate-500">
                    {row.afterJson ? JSON.stringify(row.afterJson) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
