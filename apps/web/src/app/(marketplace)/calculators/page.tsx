'use client';

import { useState, type FormEvent } from 'react';
import { Calculator } from 'lucide-react';
import { Badge, Button, Card } from '@buildmate/ui';
import { apiRequest } from '@/lib/api-client';

type CalcTab = 'paint' | 'tiles' | 'bricks';

export default function CalculatorsPage() {
  const [tab, setTab] = useState<CalcTab>('paint');
  const [areaSqft, setAreaSqft] = useState('400');
  const [coats, setCoats] = useState('2');
  const [roomLengthFt, setRoomLengthFt] = useState('12');
  const [roomWidthFt, setRoomWidthFt] = useState('10');
  const [wallLengthFt, setWallLengthFt] = useState('20');
  const [wallHeightFt, setWallHeightFt] = useState('10');
  const [thickness, setThickness] = useState<'4' | '9'>('9');
  const [output, setOutput] = useState<{ disclaimer: string; result: Record<string, string | number> } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCalculate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (tab === 'paint') {
        const res = await apiRequest<{ disclaimer: string; result: Record<string, string | number> }>(
          '/calculators/paint',
          { method: 'POST', body: JSON.stringify({ areaSqft, coats }) },
        );
        setOutput(res.data);
      } else if (tab === 'tiles') {
        const res = await apiRequest<{ disclaimer: string; result: Record<string, string | number> }>(
          '/calculators/tiles',
          { method: 'POST', body: JSON.stringify({ roomLengthFt, roomWidthFt }) },
        );
        setOutput(res.data);
      } else {
        const res = await apiRequest<{ disclaimer: string; result: Record<string, string | number> }>(
          '/calculators/bricks',
          {
            method: 'POST',
            body: JSON.stringify({ wallLengthFt, wallHeightFt, wallThicknessInches: thickness }),
          },
        );
        setOutput(res.data);
      }
    } catch {
      setError('Please enter valid positive numbers.');
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2.5">
        <Calculator className="h-6 w-6 text-amber-600" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-slate-900">Smart Material Calculators</h1>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        Deterministic backend-powered estimators for planning construction quantities.
      </p>

      <div className="mt-6 flex gap-2">
        {(['paint', 'tiles', 'bricks'] as CalcTab[]).map((t) => (
          <Button
            key={t}
            variant={tab === t ? 'primary' : 'outline'}
            size="sm"
            onClick={() => {
              setTab(t);
              setOutput(null);
            }}
          >
            {t === 'paint' ? 'Paint Coverage' : t === 'tiles' ? 'Tiles & Area' : 'Bricks & Cement'}
          </Button>
        ))}
      </div>

      <Card className="mt-6">
        <form onSubmit={(e) => void handleCalculate(e)} className="grid gap-4 sm:grid-cols-2">
          {tab === 'paint' ? (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700">Wall Area (sq.ft)</label>
                <input type="number" value={areaSqft} onChange={(e) => setAreaSqft(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Number of Coats</label>
                <input type="number" min={1} max={5} value={coats} onChange={(e) => setCoats(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
              </div>
            </>
          ) : tab === 'tiles' ? (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700">Room Length (ft)</label>
                <input type="number" value={roomLengthFt} onChange={(e) => setRoomLengthFt(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Room Width (ft)</label>
                <input type="number" value={roomWidthFt} onChange={(e) => setRoomWidthFt(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700">Wall Length (ft)</label>
                <input type="number" value={wallLengthFt} onChange={(e) => setWallLengthFt(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Wall Height (ft)</label>
                <input type="number" value={wallHeightFt} onChange={(e) => setWallHeightFt(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Wall Thickness</label>
                <select value={thickness} onChange={(e) => setThickness(e.target.value as '4' | '9')} className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
                  <option value="9">9 inch (load-bearing / exterior)</option>
                  <option value="4">4 inch (partition wall)</option>
                </select>
              </div>
            </>
          )}
          <div className="sm:col-span-2">
            <Button type="submit">Calculate Estimate</Button>
          </div>
        </form>

        {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}

        {output ? (
          <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <Badge tone="amber">Estimate Only</Badge>
            <dl className="mt-3 grid gap-3 sm:grid-cols-3">
              {Object.entries(output.result).map(([key, value]) => (
                <div key={key} className="rounded bg-white p-3">
                  <dt className="text-xs text-slate-500">{key}</dt>
                  <dd className="mt-1 text-lg font-bold text-slate-900">{String(value)}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-amber-900">{output.disclaimer}</p>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
