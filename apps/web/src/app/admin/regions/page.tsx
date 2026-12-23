'use client';

import { useEffect, useState } from 'react';
import { Badge, Card, Skeleton } from '@buildmate/ui';
import { apiRequest } from '@/lib/api-client';

interface RegionsPayload {
  countries: Array<{
    code: string;
    name: string;
    defaultCurrencyCode: string;
    defaultLocale: string;
    timezone: string;
    measurementSystem: string;
    isActive: boolean;
  }>;
  currencies: Array<{
    code: string;
    name: string;
    symbol: string;
    minorUnitDigits: number;
    isActive: boolean;
  }>;
  taxRules: Array<{
    code: string;
    name: string;
    countryCode: string;
    ratePercent: string;
    isDefault: boolean;
  }>;
}

export default function AdminRegionsPage() {
  const [data, setData] = useState<RegionsPayload | null>(null);

  useEffect(() => {
    apiRequest<RegionsPayload>('/config/regions')
      .then((res) => setData(res.data))
      .catch(() => {});
  }, []);

  if (!data) return <Skeleton className="h-64 w-full rounded-xl" />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Regions, Currencies &amp; Tax Config</h1>
        <p className="mt-1 text-sm text-slate-600">
          Database-driven internationalization baseline supporting Nepal launch and global expansion.
        </p>
      </div>

      <Card>
        <h2 className="font-semibold text-slate-900">Countries</h2>
        <div className="mt-3 space-y-2 text-sm">
          {data.countries.map((c) => (
            <div key={c.code} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
              <div>
                <p className="font-medium text-slate-900">{c.name} ({c.code})</p>
                <p className="text-xs text-slate-500">
                  {c.defaultCurrencyCode} · {c.defaultLocale} · {c.timezone} · {c.measurementSystem}
                </p>
              </div>
              <Badge tone={c.isActive ? 'green' : 'neutral'}>{c.isActive ? 'Active' : 'Ready'}</Badge>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold text-slate-900">Currencies</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {data.currencies.map((cur) => (
            <div key={cur.code} className="rounded-lg border border-slate-200 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-bold">{cur.code}</span>
                <Badge tone={cur.isActive ? 'green' : 'neutral'}>{cur.isActive ? 'Active' : 'Inactive'}</Badge>
              </div>
              <p className="mt-1 text-xs text-slate-500">{cur.name} ({cur.symbol})</p>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold text-slate-900">Tax Rules</h2>
        <div className="mt-3 space-y-2 text-sm">
          {data.taxRules.map((t) => (
            <div key={t.code} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
              <div>
                <p className="font-medium text-slate-900">{t.name}</p>
                <p className="font-mono text-xs text-slate-500">{t.code} · {t.countryCode}</p>
              </div>
              <Badge tone={t.isDefault ? 'amber' : 'neutral'}>{t.ratePercent}%</Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
