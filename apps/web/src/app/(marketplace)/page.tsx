import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  Calculator,
  Layers,
  Scale,
  Search,
  Store,
} from 'lucide-react';
import { INITIAL_HARDWARE_CATEGORIES } from '@buildmate/shared-constants';
import { Badge, Card } from '@buildmate/ui';

const highlights = [
  {
    title: 'Verified Local Sellers',
    description:
      'Every hardware shop, wholesaler, and distributor completes business & PAN/VAT verification before listing offers.',
    icon: BadgeCheck,
  },
  {
    title: 'Standardized Specifications',
    description:
      'One clean master product catalogue keeps models, grades, units, and technical specs consistent across sellers.',
    icon: Layers,
  },
  {
    title: 'Transparent Price Comparison',
    description:
      'Compare competing offers, minimum order quantities, warranties, and delivery options side by side before buying.',
    icon: Scale,
  },
];

export default function HomePage() {
  return (
    <div>
      <section className="border-b border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <Badge tone="amber" className="border-amber-500/40 bg-amber-500/15 text-amber-300">
            Verified Hardware &amp; Construction Marketplace
          </Badge>
          <h1 className="mt-5 max-w-3xl text-3xl font-bold tracking-tight sm:text-5xl">
            Everything for Building, Electrical, Plumbing &amp; Tools
          </h1>
          <p className="mt-4 max-w-2xl text-base text-slate-300 sm:text-lg">
            Discover standardized hardware products, compare prices from verified local shops and
            wholesalers, estimate material quantities, and order with confidence across Nepal.
          </p>

          <form action="/search" method="GET" className="mt-8 flex max-w-2xl gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-3 h-5 w-5 text-slate-400"
                aria-hidden="true"
              />
              <input
                name="q"
                type="search"
                placeholder="Search cement, drills, PVC pipes, brand, model, or SKU..."
                className="h-11 w-full rounded-lg bg-white pl-11 pr-4 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-amber-600 px-5 text-sm font-medium text-white hover:bg-amber-700"
            >
              Search
            </button>
          </form>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/search"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-slate-900 hover:bg-slate-100"
            >
              Browse Catalog
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/calculators"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 text-sm font-medium text-slate-100 hover:bg-slate-700"
            >
              <Calculator className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Material Calculators
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold text-slate-900">
            Browse Hardware Categories ({INITIAL_HARDWARE_CATEGORIES.length})
          </h2>
          <Link href="/search" className="text-sm font-medium text-amber-700 hover:underline">
            View all products →
          </Link>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 md:grid-cols-4">
          {INITIAL_HARDWARE_CATEGORIES.map((category) => (
            <Link
              key={category.slug}
              href={`/search?categorySlug=${encodeURIComponent(category.slug)}`}
              className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm transition-colors hover:border-amber-400 hover:bg-amber-50/40"
            >
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-semibold text-slate-600">
                {String(category.sortOrder).padStart(2, '0')}
              </span>
              <span className="font-medium text-slate-800">{category.name}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
        <h2 className="text-xl font-bold text-slate-900">Why Shop on BuildMate?</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} className="h-full">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{item.description}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-8 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
              <Store className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Own a hardware shop, wholesaler, or manufacturing unit?
              </h2>
              <p className="mt-1 max-w-xl text-sm text-slate-600">
                Apply to open a verified BuildMate storefront, sync your physical counter POS and
                online inventory, and receive bulk inquiries from contractors.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              href="/seller"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-amber-600 px-4 text-sm font-medium text-white hover:bg-amber-700"
            >
              Become a Seller
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/supplier"
              className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Supply Wholesale
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
