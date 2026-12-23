'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Skeleton } from '@buildmate/ui';
import { apiRequest } from '@/lib/api-client';

interface SearchProductItem {
  id: string;
  slug: string;
  name: string;
  modelNumber: string | null;
  category: { slug: string; name: string };
  brand: { name: string } | null;
  offers: Array<{ unitPrice: string; currencyCode: string; sellingUnitCode: string }>;
  _count: { offers: number };
}

function SearchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialQ = searchParams.get('q') ?? '';
  const initialCategory = searchParams.get('categorySlug') ?? '';
  const initialSort = searchParams.get('sort') ?? 'relevance';

  const [queryText, setQueryText] = useState(initialQ);
  const [sort, setSort] = useState(initialSort);
  const [items, setItems] = useState<SearchProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams();
    if (initialQ) qs.set('q', initialQ);
    if (initialCategory) qs.set('categorySlug', initialCategory);
    if (initialSort) qs.set('sort', initialSort);

    apiRequest<SearchProductItem[]>(`/search/products?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setItems(res.data);
        setError(null);
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to load search results right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialQ, initialCategory, initialSort]);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (queryText.trim()) qs.set('q', queryText.trim());
    if (initialCategory) qs.set('categorySlug', initialCategory);
    if (sort) qs.set('sort', sort);
    router.push(`/search?${qs.toString()}`);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-5 w-5 text-slate-400" aria-hidden="true" />
          <input
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search products, models, brands, SKUs..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="relevance">Relevance</option>
          <option value="price_asc">Lowest Price</option>
          <option value="price_desc">Highest Price</option>
          <option value="newest">Newest</option>
        </select>
        <Button type="submit">Apply</Button>
      </form>

      {initialCategory ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-slate-600">
          <span>Category:</span>
          <Badge tone="amber">{initialCategory}</Badge>
          <Link href="/search" className="text-xs text-amber-700 underline">
            Clear
          </Link>
        </div>
      ) : null}

      <div className="mt-8">
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-44 rounded-xl" />
            <Skeleton className="h-44 rounded-xl" />
            <Skeleton className="h-44 rounded-xl" />
            <Skeleton className="h-44 rounded-xl" />
          </div>
        ) : error ? (
          <Card className="border-red-200 bg-red-50 text-sm text-red-700">{error}</Card>
        ) : items.length === 0 ? (
          <EmptyState
            title="No matching master products found"
            description="Approved products added by moderators and seller catalogue submissions will appear here automatically."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => (
              <Link key={item.id} href={`/products/${item.slug}`}>
                <Card className="h-full transition-colors hover:border-amber-400">
                  <Badge>{item.category.name}</Badge>
                  <h3 className="mt-3 font-semibold text-slate-900">{item.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.brand?.name ?? 'Unbranded / Commodity'}
                    {item.modelNumber ? ` · ${item.modelNumber}` : ''}
                  </p>
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    {item.offers[0] ? (
                      <p className="text-sm font-bold text-slate-900">
                        From {item.offers[0].currencyCode} {Number(item.offers[0].unitPrice).toLocaleString()}
                        <span className="font-normal text-slate-500"> / {item.offers[0].sellingUnitCode}</span>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500">No active offers yet</p>
                    )}
                    <p className="mt-1 text-xs text-amber-700">{item._count.offers} seller offer(s)</p>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10"><Skeleton className="h-40 w-full" /></div>}>
      <SearchContent />
    </Suspense>
  );
}
