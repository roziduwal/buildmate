'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card } from '@buildmate/ui';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';

interface CommissionRule {
  id: string;
  code: string;
  name: string;
  scope: string;
  calcType: string;
  percentRate: string;
  fixedAmount: string;
  priority: number;
  isActive: boolean;
}

export default function AdminCommissionsPage() {
  const { authFetch, accessToken } = useAuth();
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [scope, setScope] = useState<'DEFAULT' | 'CATEGORY' | 'SELLER'>('DEFAULT');
  const [calcType, setCalcType] = useState<'PERCENT' | 'FIXED' | 'HYBRID'>('PERCENT');
  const [percentRate, setPercentRate] = useState('5.00');
  const [fixedAmount, setFixedAmount] = useState('0.00');
  const [priority, setPriority] = useState('100');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    const res = await authFetch<CommissionRule[]>('/admin/commissions');
    setRules(res.data);
  }, [authFetch, accessToken]);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    authFetch<CommissionRule[]>('/admin/commissions')
      .then((res) => {
        if (active) setRules(res.data);
      })
      .catch(() => {
        if (active) setError('Unable to load commission rules.');
      });
    return () => {
      active = false;
    };
  }, [authFetch, accessToken]);

  async function addRule(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      await authFetch('/admin/commissions', {
        method: 'POST',
        body: JSON.stringify({
          code,
          name,
          scope,
          calcType,
          percentRate,
          fixedAmount,
          priority: Number(priority),
        }),
      });
      setCode('');
      setName('');
      setNotice('Commission rule created.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to create rule.');
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Commissions Engine</h1>
        <p className="mt-1 text-sm text-slate-600">
          Precedence: Seller override &gt; Category rule &gt; Subscription &gt; Platform default.
          Stored with exact Decimal(18,4) math.
        </p>
      </div>

      {notice ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div> : null}
      {error ? <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      <Card>
        <h2 className="font-semibold text-slate-900">Add Commission Rule</h2>
        <form onSubmit={(e) => void addRule(e)} className="mt-4 grid gap-3 sm:grid-cols-3">
          <input required placeholder="CODE (e.g. CAT_CEMENT_3)" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
          <input required placeholder="Display name" value={name} onChange={(e) => setName(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
          <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
            <option value="DEFAULT">DEFAULT</option>
            <option value="CATEGORY">CATEGORY</option>
            <option value="SELLER">SELLER</option>
          </select>
          <select value={calcType} onChange={(e) => setCalcType(e.target.value as typeof calcType)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
            <option value="PERCENT">PERCENT</option>
            <option value="FIXED">FIXED</option>
            <option value="HYBRID">HYBRID</option>
          </select>
          <input placeholder="Percent rate (%)" value={percentRate} onChange={(e) => setPercentRate(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
          <input placeholder="Fixed amount (NPR)" value={fixedAmount} onChange={(e) => setFixedAmount(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
          <input type="number" placeholder="Priority (lower wins)" value={priority} onChange={(e) => setPriority(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
          <div className="sm:col-span-2 flex items-center">
            <Button type="submit">Create Rule</Button>
          </div>
        </form>
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Rule</th>
              <th className="px-4 py-3">Scope</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Rate / Fee</th>
              <th className="px-4 py-3">Priority</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rules.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900">{r.name}</p>
                  <p className="font-mono text-xs text-slate-500">{r.code}</p>
                </td>
                <td className="px-4 py-3"><Badge>{r.scope}</Badge></td>
                <td className="px-4 py-3">{r.calcType}</td>
                <td className="px-4 py-3 font-mono text-xs">
                  {r.percentRate}% + NPR {r.fixedAmount}
                </td>
                <td className="px-4 py-3">{r.priority}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
