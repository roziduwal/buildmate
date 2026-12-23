'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, EmptyState, Skeleton } from '@buildmate/ui';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';

interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  status: string;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  userRoles: Array<{ role: { code: string; name: string } }>;
}

export default function AdminUsersPage() {
  const { authFetch, accessToken } = useAuth();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '50' });
      if (q.trim()) qs.set('q', q.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const res = await authFetch<AdminUserRow[]>(`/admin/users?${qs.toString()}`);
      setUsers(res.data);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, accessToken, q, statusFilter]);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    const qs = new URLSearchParams({ limit: '50' });
    if (q.trim()) qs.set('q', q.trim());
    if (statusFilter) qs.set('status', statusFilter);
    authFetch<AdminUserRow[]>(`/admin/users?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setUsers(res.data);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiClientError ? err.message : 'Unable to load users.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authFetch, accessToken, q, statusFilter]);

  async function updateStatus(userId: string, status: 'ACTIVE' | 'SUSPENDED') {
    setError(null);
    setNotice(null);
    try {
      await authFetch(`/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          reason: `Updated to ${status} by Platform Admin via Console.`,
        }),
      });
      setNotice(`User status updated to ${status}.`);
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Status update failed.');
    }
  }

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    void loadUsers();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Users Management</h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect accounts, roles, verification status, and suspend/reactivate users (non-Super
          Admins cannot alter Super Admin accounts).
        </p>
      </div>

      <form onSubmit={handleSearch} className="flex flex-wrap gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search email or full name..."
          className="h-10 min-w-[240px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
          <option value="SUSPENDED">SUSPENDED</option>
          <option value="LOCKED">LOCKED</option>
        </select>
        <Button type="submit">Search</Button>
      </form>

      {notice ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div> : null}
      {error ? <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      {loading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : users.length === 0 ? (
        <EmptyState title="No users found" description="Try clearing the search query or status filter." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSuper = u.userRoles.some((ur) => ur.role.code === 'SUPER_ADMIN');
                return (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{u.fullName}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {u.userRoles.map((ur) => (
                          <Badge key={ur.role.code} tone={ur.role.code === 'SUPER_ADMIN' ? 'blue' : 'neutral'}>
                            {ur.role.code}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          u.status === 'ACTIVE'
                            ? 'green'
                            : u.status === 'SUSPENDED' || u.status === 'LOCKED'
                              ? 'red'
                              : 'amber'
                        }
                      >
                        {u.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!isSuper ? (
                        u.status === 'ACTIVE' ? (
                          <Button size="sm" variant="danger" onClick={() => void updateStatus(u.id, 'SUSPENDED')}>
                            Suspend
                          </Button>
                        ) : (
                          <Button size="sm" onClick={() => void updateStatus(u.id, 'ACTIVE')}>
                            Activate
                          </Button>
                        )
                      ) : (
                        <span className="text-xs text-slate-400">Protected</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
