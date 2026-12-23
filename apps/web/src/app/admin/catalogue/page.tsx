'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, EmptyState } from '@buildmate/ui';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';

interface CategoryNode {
  id: string;
  slug: string;
  name: string;
  path: string;
  children: CategoryNode[];
}

interface BrandRow {
  id: string;
  slug: string;
  name: string;
  isVerified: boolean;
}

interface ProductRow {
  id: string;
  productCode: string;
  name: string;
  slug: string;
  modelNumber: string | null;
  category: { name: string };
  brand: { name: string } | null;
  images?: Array<{ id: string; url: string; altText: string | null; isPrimary: boolean }>;
  _count: { offers: number };
}

export default function AdminCataloguePage() {
  const { authFetch, accessToken } = useAuth();
  const [tab, setTab] = useState<'products' | 'categories' | 'brands'>('products');
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [brands, setBrands] = useState<BrandRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Forms
  const [brandName, setBrandName] = useState('');
  const [brandSlug, setBrandSlug] = useState('');
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catParentId, setCatParentId] = useState('');

  const [prodName, setProdName] = useState('');
  const [prodModel, setProdModel] = useState('');
  const [prodCatId, setProdCatId] = useState('');
  const [prodBrandId, setProdBrandId] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodUnit, setProdUnit] = useState('PIECE');
  const [prodVariant, setProdVariant] = useState('Standard');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const loadAll = useCallback(async () => {
    if (!accessToken) return;
    const [cRes, bRes, pRes] = await Promise.all([
      authFetch<CategoryNode[]>('/categories/tree'),
      authFetch<BrandRow[]>('/brands'),
      authFetch<ProductRow[]>('/products?limit=50'),
    ]);
    setCategories(cRes.data);
    setBrands(bRes.data);
    setProducts(pRes.data);
    if (!prodCatId && cRes.data[0]) setProdCatId(cRes.data[0].id);
  }, [authFetch, accessToken, prodCatId]);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    Promise.all([
      authFetch<CategoryNode[]>('/categories/tree'),
      authFetch<BrandRow[]>('/brands'),
      authFetch<ProductRow[]>('/products?limit=50'),
    ])
      .then(([cRes, bRes, pRes]) => {
        if (!active) return;
        setCategories(cRes.data);
        setBrands(bRes.data);
        setProducts(pRes.data);
        setProdCatId((prev) => prev || cRes.data[0]?.id || '');
      })
      .catch(() => {
        if (active) setError('Unable to load catalogue data.');
      });
    return () => {
      active = false;
    };
  }, [authFetch, accessToken]);

  function formatApiError(err: unknown, fallback: string): string {
    if (err instanceof ApiClientError) {
      if (err.details && err.details.length > 0) {
        const detailText = err.details
          .map((d) => (d.field ? `${d.field}: ${d.message}` : d.message))
          .join(' · ');
        return `${err.message} (${detailText})`;
      }
      return err.message;
    }
    return fallback;
  }

  async function addBrand(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await authFetch('/admin/brands', {
        method: 'POST',
        body: JSON.stringify({ name: brandName, slug: brandSlug, isVerified: true }),
      });
      setBrandName('');
      setBrandSlug('');
      setNotice('Brand created.');
      await loadAll();
    } catch (err) {
      setError(formatApiError(err, 'Unable to create brand.'));
    }
  }

  async function addCategory(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await authFetch('/admin/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: catName,
          slug: catSlug,
          ...(catParentId ? { parentId: catParentId } : {}),
        }),
      });
      setCatName('');
      setCatSlug('');
      setNotice('Category created.');
      await loadAll();
    } catch (err) {
      setError(formatApiError(err, 'Unable to create category.'));
    }
  }

  async function handleProductImageUpload(file: File | null) {
    if (!file) return;
    setError(null);
    setNotice(null);
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await authFetch<{ url: string }>('/files/images?folder=products', {
        method: 'POST',
        body: formData,
      });
      setProdImageUrl(res.data.url);
      setNotice('Image uploaded to Cloudinary.');
    } catch (err) {
      setError(formatApiError(err, 'Unable to upload image to Cloudinary.'));
    } finally {
      setUploadingImage(false);
    }
  }

  async function addProduct(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await authFetch('/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          name: prodName,
          modelNumber: prodModel || undefined,
          categoryId: prodCatId,
          brandId: prodBrandId || undefined,
          isUnbrandedCommodity: !prodBrandId,
          baseUnitCode: prodUnit,
          description: prodDesc,
          ...(prodImageUrl.trim()
            ? {
                images: [
                  {
                    url: prodImageUrl.trim(),
                    altText: prodName.trim() || undefined,
                    isPrimary: true,
                  },
                ],
              }
            : {}),
          variants: [{ title: prodVariant }],
        }),
      });
      setProdName('');
      setProdModel('');
      setProdDesc('');
      setProdImageUrl('');
      setNotice('Approved master product created.');
      await loadAll();
    } catch (err) {
      setError(formatApiError(err, 'Unable to create product.'));
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Master Catalogue</h1>
        <p className="mt-1 text-sm text-slate-600">
          Central standardized products, brands, and expandable categories shared across all sellers.
        </p>
      </div>

      <div className="flex gap-2">
        {(['products', 'categories', 'brands'] as const).map((t) => (
          <Button key={t} size="sm" variant={tab === t ? 'primary' : 'outline'} onClick={() => setTab(t)}>
            {t === 'products' ? `Master Products (${products.length})` : t === 'categories' ? `Categories (${categories.length})` : `Brands (${brands.length})`}
          </Button>
        ))}
      </div>

      {notice ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div> : null}
      {error ? <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      {tab === 'products' ? (
        <div className="space-y-6">
          <Card>
            <h2 className="font-semibold text-slate-900">Create Master Product</h2>
            <form onSubmit={(e) => void addProduct(e)} className="mt-4 grid gap-3 sm:grid-cols-2">
              <input required placeholder="Product name (e.g. Bosch GSB 600 Drill)" value={prodName} onChange={(e) => setProdName(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
              <input placeholder="Model number (optional)" value={prodModel} onChange={(e) => setProdModel(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
              <select value={prodCatId} onChange={(e) => setProdCatId(e.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select value={prodBrandId} onChange={(e) => setProdBrandId(e.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
                <option value="">Unbranded / Commodity</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              <input required placeholder="Base Unit (PIECE, KG, BAG, METER, LITRE...)" value={prodUnit} onChange={(e) => setProdUnit(e.target.value.toUpperCase())} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
              <input required placeholder="Default Variant Title (e.g. 50kg Bag)" value={prodVariant} onChange={(e) => setProdVariant(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
              <textarea required minLength={5} placeholder="Standardized technical description (min 5 characters)" value={prodDesc} onChange={(e) => setProdDesc(e.target.value)} className="sm:col-span-2 min-h-[80px] rounded-lg border border-slate-300 p-3 text-sm" />
              <div className="sm:col-span-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700">
                    Product Image (Cloudinary)
                  </label>
                  <label className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    {uploadingImage ? 'Uploading...' : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingImage}
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        void handleProductImageUpload(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <input
                  type="url"
                  placeholder="https://res.cloudinary.com/... (auto-filled after upload, or paste URL)"
                  value={prodImageUrl}
                  onChange={(e) => setProdImageUrl(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                />
                {prodImageUrl ? (
                  <div className="flex items-center gap-3 pt-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={prodImageUrl}
                      alt="Product preview"
                      className="h-14 w-14 rounded-md border border-slate-200 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setProdImageUrl('')}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Remove image
                    </button>
                  </div>
                ) : null}
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={uploadingImage}>Publish Master Product</Button>
              </div>
            </form>
          </Card>

          {products.length === 0 ? (
            <EmptyState title="No master products yet" description="Create your first standardized hardware product above so sellers can attach offers." />
          ) : (
            <div className="space-y-2">
              {products.map((p) => (
                <Card key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="flex items-center gap-3">
                    {p.images?.[0]?.url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={p.images[0].url}
                        alt={p.images[0].altText ?? p.name}
                        className="h-12 w-12 rounded-md border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50 text-[10px] text-slate-400">
                        No img
                      </div>
                    )}
                    <div>
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-xs text-slate-500">
                        {p.productCode} · {p.category.name} · {p.brand?.name ?? 'Commodity'}
                        {p.modelNumber ? ` · ${p.modelNumber}` : ''}
                      </p>
                    </div>
                  </div>
                  <Badge tone="blue">{p._count.offers} offer(s)</Badge>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'categories' ? (
        <div className="space-y-6">
          <Card>
            <h2 className="font-semibold text-slate-900">Add Category</h2>
            <form onSubmit={(e) => void addCategory(e)} className="mt-4 grid gap-3 sm:grid-cols-3">
              <input required placeholder="Category name" value={catName} onChange={(e) => setCatName(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
              <input required placeholder="slug-lowercase" value={catSlug} onChange={(e) => setCatSlug(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
              <select value={catParentId} onChange={(e) => setCatParentId(e.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
                <option value="">Top-level category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>Child of: {c.name}</option>
                ))}
              </select>
              <div className="sm:col-span-3">
                <Button type="submit">Create Category</Button>
              </div>
            </form>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {categories.map((cat) => (
              <Card key={cat.id} className="p-4">
                <p className="font-semibold text-slate-900">{cat.name}</p>
                <p className="font-mono text-xs text-slate-500">{cat.path}</p>
                {cat.children.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {cat.children.map((ch) => (
                      <Badge key={ch.id}>{ch.name}</Badge>
                    ))}
                  </div>
                ) : null}
              </Card>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <Card>
            <h2 className="font-semibold text-slate-900">Add Brand</h2>
            <form onSubmit={(e) => void addBrand(e)} className="mt-4 flex flex-wrap gap-3">
              <input required placeholder="Brand name" value={brandName} onChange={(e) => setBrandName(e.target.value)} className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm" />
              <input required placeholder="brand-slug" value={brandSlug} onChange={(e) => setBrandSlug(e.target.value)} className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm" />
              <Button type="submit">Create Brand</Button>
            </form>
          </Card>
          {brands.length === 0 ? (
            <EmptyState title="No brands yet" description="Add brands like Bosch, Makita, Asian Paints, or Shivam Cement above." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              {brands.map((b) => (
                <Card key={b.id} className="flex items-center justify-between p-4">
                  <div>
                    <p className="font-medium text-slate-900">{b.name}</p>
                    <p className="font-mono text-xs text-slate-500">{b.slug}</p>
                  </div>
                  {b.isVerified ? <Badge tone="green">Verified</Badge> : null}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
