'use client';

import { useEffect, useState } from 'react';
import { Badge, Button, Card, Skeleton } from '@buildmate/ui';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';

interface PermissionItem {
  id: string;
  code: string;
  domain: string;
  description: string | null;
}

interface RoleItem {
  id: string;
  code: string;
  scope: string;
  name: string;
  permissions: Array<{ permission: { id: string; code: string } }>;
}

export default function AdminRolesPage() {
  const { authFetch, accessToken } = useAuth();
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    Promise.all([
      authFetch<RoleItem[]>('/admin/roles'),
      authFetch<PermissionItem[]>('/admin/permissions'),
    ])
      .then(([rRes, pRes]) => {
        setRoles(rRes.data);
        setPermissions(pRes.data);
        if (rRes.data[0]) {
          setSelectedRoleId(rRes.data[0].id);
          setCheckedIds(new Set(rRes.data[0].permissions.map((p) => p.permission.id)));
        }
      })
      .catch((err) =>
        setError(err instanceof ApiClientError ? err.message : 'Super Admin permission required.'),
      )
      .finally(() => setLoading(false));
  }, [authFetch, accessToken]);

  function selectRole(role: RoleItem) {
    setSelectedRoleId(role.id);
    setCheckedIds(new Set(role.permissions.map((p) => p.permission.id)));
    setNotice(null);
    setError(null);
  }

  function togglePerm(id: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function savePermissions() {
    if (!selectedRoleId) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      await authFetch(`/admin/roles/${selectedRoleId}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissionIds: Array.from(checkedIds) }),
      });
      setNotice('Role permissions updated and logged to Audit Trail.');
      setRoles((prev) =>
        prev.map((r) =>
          r.id === selectedRoleId
            ? {
                ...r,
                permissions: permissions
                  .filter((p) => checkedIds.has(p.id))
                  .map((p) => ({ permission: { id: p.id, code: p.code } })),
              }
            : r,
        ),
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to save permissions.');
    } finally {
      setSaving(false);
    }
  }

  const selectedRole = roles.find((r) => r.id === selectedRoleId);
  const grouped = permissions.reduce<Record<string, PermissionItem[]>>((acc, p) => {
    const list = acc[p.domain] ?? [];
    list.push(p);
    acc[p.domain] = list;
    return acc;
  }, {});

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Roles &amp; Permissions Matrix</h1>
        <p className="mt-1 text-sm text-slate-600">
          20 scoped roles across Platform, Seller, Customer, and Supplier namespaces. Changes are
          audit-logged.
        </p>
      </div>

      {notice ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div> : null}
      {error ? <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      {loading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="p-3 lg:col-span-1">
            <ul className="space-y-1">
              {roles.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => selectRole(r)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
                      r.id === selectedRoleId
                        ? 'bg-amber-50 font-semibold text-amber-900'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{r.code}</span>
                    <Badge>{r.scope}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="space-y-5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-bold text-slate-900">{selectedRole?.name}</h2>
                <p className="text-xs text-slate-500">
                  {selectedRole?.code} · {checkedIds.size} permission(s) granted
                </p>
              </div>
              <Button disabled={saving || !selectedRole} onClick={() => void savePermissions()}>
                {saving ? 'Saving...' : 'Save Permissions'}
              </Button>
            </div>

            <div className="space-y-4">
              {Object.entries(grouped).map(([domain, list]) => (
                <div key={domain}>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {domain}
                  </h3>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {list.map((p) => (
                      <label
                        key={p.id}
                        className="flex items-start gap-2 rounded-lg border border-slate-200 p-2.5 text-xs hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={checkedIds.has(p.id)}
                          onChange={() => togglePerm(p.id)}
                          className="mt-0.5 accent-amber-600"
                        />
                        <span>
                          <span className="block font-mono font-medium text-slate-800">{p.code}</span>
                          <span className="text-slate-500">{p.description}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
