'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge, Button, Card, EmptyState } from '@buildmate/ui';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';

interface ProductDetail {
  id: string;
  name: string;
  modelNumber: string | null;
  description: string;
  warrantySummary: string | null;
  baseUnit: { code: string; name: string };
  brand: { name: string } | null;
  category: { name: string; slug: string };
  images: Array<{ id: string; url: string; altText: string | null; isPrimary: boolean }>;
  attributeValues: Array<{ id: string; valueText: string | null; valueNumber: string | null; attribute: { name: string } }>;
  offers: Array<{
    id: string;
    sellerSku: string;
    unitPrice: string;
    currencyCode: string;
    sellingUnitCode: string;
    moq: string;
    sellerWarranty: string | null;
    requiresCustomDeliveryQuote: boolean;
    seller: {
      sellerCode: string;
      ratingAvg: string;
      store: { name: string; slug: string } | null;
      organization: { taxRegistrationType: string };
    };
    variant: { title: string };
  }>;
}

export default function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { user, authFetch } = useAuth();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<ProductDetail>(`/products/${slug}`)
      .then((res) => setProduct(res.data))
      .catch(() => setError('Product not found.'));
  }, [slug]);

  async function addToCart(offerId: string, moq: string) {
    setError(null);
    setNotice(null);
    if (!user) {
      setError('Please sign in first to add offers to your cart.');
      return;
    }
    try {
      await authFetch('/cart/items', {
        method: 'POST',
        body: JSON.stringify({ sellerOfferId: offerId, qtySellingUnit: moq }),
      });
      setNotice('Added to cart.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to add item.');
    }
  }

  if (!product && !error) return <div className="mx-auto max-w-5xl p-8 text-sm">Loading product...</div>;
  if (!product) {
    return (
      <div className="mx-auto max-w-3xl p-10">
        <EmptyState title="Product not found" description={error ?? 'This master product does not exist.'} action={<Link href="/search" className="text-amber-700 underline">Back to catalog</Link>} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="text-xs text-slate-500">
        <Link href={`/search?categorySlug=${product.category.slug}`} className="hover:underline">
          {product.category.name}
        </Link>
      </div>
      <h1 className="mt-2 text-3xl font-bold text-slate-900">{product.name}</h1>
      <p className="mt-1 text-sm text-slate-600">
        {product.brand?.name ?? 'Commodity'}
        {product.modelNumber ? ` · Model ${product.modelNumber}` : ''}
        {` · Base Unit: ${product.baseUnit.name}`}
      </p>
      {product.images.length > 0 ? (
        <div className="mt-5 flex flex-wrap gap-3">
          {product.images.map((img) => (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={img.id}
              src={img.url}
              alt={img.altText ?? product.name}
              className="h-56 w-56 rounded-xl border border-slate-200 bg-white object-cover"
            />
          ))}
        </div>
      ) : null}
      <p className="mt-4 max-w-3xl text-sm text-slate-700">{product.description}</p>

      {notice ? <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div> : null}
      {error ? <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      {product.attributeValues.length > 0 ? (
        <Card className="mt-8">
          <h2 className="font-semibold text-slate-900">Technical Specifications (Master Catalogue)</h2>
          <dl className="mt-3 grid gap-3 sm:grid-cols-3 text-sm">
            {product.attributeValues.map((av) => (
              <div key={av.id} className="rounded bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">{av.attribute.name}</dt>
                <dd className="font-medium text-slate-900">{av.valueText ?? av.valueNumber ?? '—'}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ) : null}

      <h2 className="mt-8 text-xl font-bold text-slate-900">
        Compare Seller Offers ({product.offers.length})
      </h2>
      <div className="mt-4 space-y-3">
        {product.offers.length === 0 ? (
          <EmptyState title="No active seller offers" description="Approved sellers can attach independent price and MOQ offers to this master product." />
        ) : (
          product.offers.map((offer) => (
            <Card key={offer.id} className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-slate-900">
                  {offer.seller.store?.name ?? offer.seller.sellerCode}
                </p>
                <p className="text-xs text-slate-500">
                  Variant: {offer.variant.title} · SKU: {offer.sellerSku} · MOQ: {offer.moq} {offer.sellingUnitCode} · {offer.seller.organization.taxRegistrationType}
                </p>
                {offer.requiresCustomDeliveryQuote ? (
                  <Badge tone="amber" className="mt-2">Custom freight quote required</Badge>
                ) : null}
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-lg font-bold text-slate-900">
                    {offer.currencyCode} {Number(offer.unitPrice).toLocaleString()}
                  </p>
                  <p className="text-xs text-slate-500">per {offer.sellingUnitCode}</p>
                </div>
                <Button onClick={() => void addToCart(offer.id, offer.moq)}>Add to Cart</Button>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
