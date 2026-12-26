import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Upload,
  X,
  Archive,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { BRANDS } from '../../shared/utils/catalogData';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  adminFetchProducts,
  adminCreateProduct,
  adminUpdateProduct,
  adminDeleteProduct,
  adminUploadImage,
  resolveAssetUrl,
} from '../../shared/api/api';

const PRESET_IMAGES = [
  { label: 'Obsidian Headphones', url: '/images/hero-obsidian.jpg' },
  { label: 'Crimson Headphones', url: '/images/hero-crimson.jpg' },
  { label: 'Pro Camera', url: '/images/camera.jpg' },
  { label: 'Smart Watch', url: '/images/smartwatch.jpg' },
  { label: 'Wireless Earbuds', url: '/images/earbuds.jpg' },
  { label: 'Soundbar X1', url: '/images/soundbar.jpg' },
  { label: 'Runner Sneakers', url: '/images/sneakers.svg' },
  { label: 'Tech Backpack', url: '/images/backpack.svg' },
  { label: 'Skincare Set', url: '/images/skincare.svg' },
  { label: 'Smart Lamp', url: '/images/smartlamp.svg' },
  { label: 'Yoga Mat', url: '/images/yogamat.svg' },
  { label: 'Sunglasses', url: '/images/sunglasses.svg' },
];

const EMPTY_FORM = {
  sku: '',
  name: '',
  category: 'Electronics',
  brand: 'SoundTech',
  badge: 'New',
  price: '',
  originalPrice: '',
  stock: '25',
  featuredScore: '90',
  description: '',
  image: '/images/hero-obsidian.jpg',
  images: ['/images/hero-obsidian.jpg'],
  specs: 'Official Warranty, Quality Inspected, Fast Delivery',
  colors: '#17191f, #38bdf8',
  sizes: '',
  models: '',
  storage: '',
  archived: false,
};

const PAGE_SIZE = 8;

export default function Products() {
  const { categories, siteSettings, lowStockThreshold, refreshProducts, notify } = useStore();
  const currency = siteSettings?.currency_symbol || '$';
  const lowThresh = lowStockThreshold || 10;

  const [adminProducts, setAdminProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All Categories');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadAdminCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const list = await adminFetchProducts();
      setAdminProducts(Array.isArray(list) ? list : []);
    } catch (err) {
      notify(err.message || 'Could not load products', 'info');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAdminCatalog();
  }, [loadAdminCatalog]);

  const categoryOptions = useMemo(() => {
    const names = categories.map((c) => c.name);
    adminProducts.forEach((p) => {
      if (p?.category) names.push(p.category);
    });
    return Array.from(new Set(['Electronics', ...names]));
  }, [categories, adminProducts]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = adminProducts.filter((p) => {
      const matchCat = catFilter === 'All Categories' || p.category === catFilter;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q);

      let matchStatus = true;
      if (statusFilter === 'active') matchStatus = !p.archived && p.stock > 0;
      else if (statusFilter === 'low_stock') matchStatus = !p.archived && p.stock > 0 && p.stock <= lowThresh;
      else if (statusFilter === 'out_of_stock') matchStatus = !p.archived && p.stock <= 0;
      else if (statusFilter === 'archived') matchStatus = Boolean(p.archived);

      return matchCat && matchQ && matchStatus;
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price_desc') sorted.sort((a, b) => b.price - a.price);
    else if (sortBy === 'stock_asc') sorted.sort((a, b) => a.stock - b.stock);
    else if (sortBy === 'name_asc') sorted.sort((a, b) => a.name.localeCompare(b.name));
    else sorted.sort((a, b) => b.id - a.id);

    return sorted;
  }, [adminProducts, search, catFilter, statusFilter, sortBy, lowThresh]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(totalPages, page);
  const paginatedProducts = filteredAndSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const openCreate = () => {
    setEditing(null);
    setFormError('');
    setForm({
      ...EMPTY_FORM,
      category: categoryOptions[0] || 'Electronics',
    });
    setModalOpen(true);
  };

  const openEdit = (prod) => {
    setEditing(prod);
    setFormError('');
    const v = prod.variations || {};
    setForm({
      sku: prod.sku || '',
      name: prod.name,
      category: prod.category,
      brand: prod.brand,
      badge: prod.badge,
      price: String(prod.price),
      originalPrice: String(prod.originalPrice),
      stock: String(prod.stock ?? 0),
      featuredScore: String(prod.featuredScore ?? 90),
      description: prod.description || '',
      image: prod.image,
      images: Array.isArray(prod.images) && prod.images.length ? prod.images : [prod.image],
      specs: (prod.specs || []).join(', '),
      colors: (prod.colors || ['#17191f']).join(', '),
      sizes: (v.sizes || []).join(', '),
      models: (v.models || []).join(', '),
      storage: (v.storage || []).join(', '),
      archived: Boolean(prod.archived),
    });
    setModalOpen(true);
  };

  const handleUploadFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminUploadImage(file);
      setForm((prev) => ({
        ...prev,
        image: res.imageUrl,
        images: Array.from(new Set([res.imageUrl, ...(prev.images || [])])),
      }));
      notify('Product image uploaded!');
    } catch (err) {
      notify(err.message || 'Image upload failed', 'info');
    } finally {
      setUploading(false);
    }
  };

  const discountPreview = useMemo(() => {
    const p = Number(form.price);
    const orig = Number(form.originalPrice);
    if (p > 0 && orig > p) {
      return Math.round(((orig - p) / orig) * 100);
    }
    return 0;
  }, [form.price, form.originalPrice]);

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');

    const priceNum = Number(form.price);
    const origNum =
      form.originalPrice !== '' ? Number(form.originalPrice) : priceNum;
    const stockNum = Number(form.stock);

    if (!form.name.trim()) {
      setFormError('Product name is required.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setFormError('Selling price must be greater than 0.');
      return;
    }
    if (!Number.isFinite(origNum) || origNum < priceNum) {
      setFormError('Regular price must be greater than or equal to the selling price.');
      return;
    }
    if (!Number.isFinite(stockNum) || stockNum < 0) {
      setFormError('Stock quantity cannot be negative.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        sku: form.sku.trim().toUpperCase(),
        name: form.name.trim(),
        category: form.category,
        brand: form.brand.trim() || 'AUREXA',
        badge: form.badge,
        price: priceNum,
        originalPrice: origNum,
        stock: Math.floor(stockNum),
        featuredScore: Number(form.featuredScore) || 88,
        description: form.description.trim(),
        image: form.image,
        images: Array.from(new Set([form.image, ...(form.images || [])])).filter(Boolean),
        specs: form.specs
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        colors: form.colors
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        variations: {
          sizes: form.sizes
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          models: form.models
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          storage: form.storage
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        },
        archived: Boolean(form.archived),
      };

      if (editing) {
        await adminUpdateProduct(editing.id, payload);
        notify(`Updated "${payload.name}"`);
      } else {
        await adminCreateProduct(payload);
        notify(`Created "${payload.name}"`);
      }

      setModalOpen(false);
      await Promise.all([loadAdminCatalog(), refreshProducts()]);
    } catch (err) {
      const msg = err.message || 'Failed to save product';
      setFormError(msg);
      notify(msg, 'info');
    } finally {
      setSaving(false);
    }
  };

  const toggleArchive = async (prod) => {
    try {
      await adminUpdateProduct(prod.id, { archived: !prod.archived });
      notify(
        prod.archived
          ? `Restored "${prod.name}" to storefront`
          : `Archived "${prod.name}" from storefront`
      );
      await Promise.all([loadAdminCatalog(), refreshProducts()]);
    } catch (err) {
      notify(err.message || 'Could not update product status', 'info');
    }
  };

  const executeDelete = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    try {
      const res = await adminDeleteProduct(confirmTarget.id);
      notify(res.message || `Removed "${confirmTarget.name}"`, 'info');
      setConfirmTarget(null);
      await Promise.all([loadAdminCatalog(), refreshProducts()]);
    } catch (err) {
      notify(err.message || 'Delete failed', 'info');
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            Product Management ({adminProducts.length})
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage SKUs, pricing, discounts, gallery images, specifications, and category-specific
            variations.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm shadow-[0_6px_20px_rgba(180,240,46,0.25)] cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" /> Add New Product
        </button>
      </div>

      {/* Search, Filters & Sort */}
      <div className="glass-card rounded-2xl p-4 border border-white/10 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by SKU, product name, or brand..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full bg-[#0b1322] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-sky-500"
          />
        </div>

        <select
          value={catFilter}
          onChange={(e) => {
            setCatFilter(e.target.value);
            setPage(1);
          }}
          className="bg-[#0b1322] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
        >
          <option value="All Categories">All Categories</option>
          {categoryOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="bg-[#0b1322] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active & In Stock</option>
          <option value="low_stock">Low Stock (≤ {lowThresh})</option>
          <option value="out_of_stock">Out of Stock</option>
          <option value="archived">Archived</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => {
            setSortBy(e.target.value);
            setPage(1);
          }}
          className="bg-[#0b1322] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
        >
          <option value="newest">Sort: Newest</option>
          <option value="price_desc">Price: High to Low</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="stock_asc">Stock: Low to High</option>
          <option value="name_asc">Name: A to Z</option>
        </select>
      </div>

      {/* Products Table */}
      <div className="glass-card rounded-2xl overflow-hidden border border-white/10">
        {loading ? (
          <p className="p-12 text-center text-sm text-slate-400">Loading catalog products...</p>
        ) : paginatedProducts.length === 0 ? (
          <p className="p-12 text-center text-sm text-slate-400">
            No products match your current search or filter criteria.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400 bg-white/[0.02]">
                  <th className="py-3.5 px-4">Product & SKU</th>
                  <th className="py-3.5 px-4">Category / Brand</th>
                  <th className="py-3.5 px-4">Variations</th>
                  <th className="py-3.5 px-4">Price & Discount</th>
                  <th className="py-3.5 px-4">Availability</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {paginatedProducts.map((prod) => {
                  const discPct =
                    prod.originalPrice > prod.price
                      ? Math.round(((prod.originalPrice - prod.price) / prod.originalPrice) * 100)
                      : 0;
                  const v = prod.variations || {};
                  const varSummary = [
                    prod.colors?.length ? `${prod.colors.length} color(s)` : null,
                    v.sizes?.length ? `${v.sizes.length} size(s)` : null,
                    v.models?.length ? `${v.models.length} model(s)` : null,
                    v.storage?.length ? `${v.storage.length} storage` : null,
                  ].filter(Boolean);

                  return (
                    <tr
                      key={prod.id}
                      className={`hover:bg-white/[0.02] transition-colors ${
                        prod.archived ? 'opacity-65' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={resolveAssetUrl(prod.image)}
                            alt={prod.name}
                            className="w-12 h-12 rounded-xl object-cover bg-[#111c33] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-white">{prod.name}</span>
                              {prod.archived ? (
                                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-600/40 text-slate-300">
                                  Archived
                                </span>
                              ) : (
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${prod.badgeColor}`}
                                >
                                  {prod.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-mono text-sky-300 mt-0.5">{prod.sku}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs">
                        <p className="text-white font-semibold">{prod.category}</p>
                        <p className="text-slate-400">{prod.brand}</p>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-slate-300">
                        {varSummary.length > 0 ? varSummary.join(' • ') : 'Standard'}
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="font-bold text-white">
                          {currency}
                          {Number(prod.price).toFixed(2)}
                        </p>
                        {discPct > 0 && (
                          <p className="text-xs text-emerald-300">
                            <span className="text-slate-500 line-through mr-1">
                              {currency}
                              {Number(prod.originalPrice).toFixed(2)}
                            </span>
                            -{discPct}%
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block text-xs font-bold px-2.5 py-1 rounded-lg border ${
                            prod.archived
                              ? 'bg-slate-500/15 text-slate-300 border-white/10'
                              : prod.stock <= 0
                                ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                                : prod.stock <= lowThresh
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                          }`}
                        >
                          {prod.archived
                            ? `Archived (${prod.stock})`
                            : prod.stock <= 0
                              ? 'Out of Stock'
                              : `${prod.stock} in stock`}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(prod)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/25 text-xs font-semibold cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleArchive(prod)}
                            title={prod.archived ? 'Restore product' : 'Archive product'}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer"
                          >
                            {prod.archived ? (
                              <ArchiveRestore className="w-3.5 h-3.5 text-[#b4f02e]" />
                            ) : (
                              <Archive className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmTarget(prod)}
                            title="Delete product"
                            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-400/25 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Showing {(safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(filteredAndSorted.length, safePage * PAGE_SIZE)} of{' '}
            {filteredAndSorted.length} products
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-2 rounded-xl bg-[#0b1322] border border-white/10 text-slate-300 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1.5 rounded-xl bg-[#0b1322] border border-white/10 text-white font-bold">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-2 rounded-xl bg-[#0b1322] border border-white/10 text-slate-300 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-[#091224] border border-white/15 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-white">
                  {editing ? `Edit "${editing.name}"` : 'Add New Product'}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-full hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {formError && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Product Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Aurexa Titanium Wireless Headphones"
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      SKU Code (Unique)
                    </label>
                    <input
                      type="text"
                      value={form.sku}
                      onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                      placeholder="Auto-generated if blank"
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Category *
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    >
                      {categoryOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Brand *
                    </label>
                    <input
                      type="text"
                      list="admin-brands"
                      value={form.brand}
                      onChange={(e) => setForm({ ...form, brand: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                    <datalist id="admin-brands">
                      {BRANDS.map((b) => (
                        <option key={b} value={b} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Badge</label>
                    <select
                      value={form.badge}
                      onChange={(e) => setForm({ ...form, badge: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    >
                      {['New', 'Pro', 'Hot', 'Eco', 'Limited', 'Sale', 'Flagship'].map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Selling Price ({currency}) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={form.price}
                      onChange={(e) => setForm({ ...form, price: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Regular Price ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={form.originalPrice}
                      onChange={(e) => setForm({ ...form, originalPrice: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Discount
                    </label>
                    <div className="w-full bg-[#0b1322] border border-white/10 rounded-xl px-3 py-2.5 text-sm font-bold text-[#b4f02e]">
                      {discountPreview > 0 ? `${discountPreview}% OFF` : 'No markdown'}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Stock Quantity *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={form.stock}
                      onChange={(e) => setForm({ ...form, stock: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {/* Image Gallery Manager */}
                <div className="space-y-2 p-4 rounded-2xl bg-[#0d182d] border border-white/10">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-300">
                      Product Images (Primary + Gallery)
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uploading ? 'Uploading...' : 'Upload Image'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadFile}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-3">
                    <img
                      src={resolveAssetUrl(form.image)}
                      alt="Primary preview"
                      className="w-14 h-14 rounded-xl object-cover bg-[#101c34] border border-[#b4f02e]/50 shrink-0"
                    />
                    <input
                      type="text"
                      value={form.image}
                      onChange={(e) => setForm({ ...form, image: e.target.value })}
                      placeholder="Primary image URL"
                      className="flex-1 bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto py-1">
                    {PRESET_IMAGES.map((preset) => (
                      <button
                        type="button"
                        key={preset.url}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            image: preset.url,
                            images: Array.from(new Set([preset.url, ...(prev.images || [])])),
                          }))
                        }
                        title={preset.label}
                        className={`w-10 h-10 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                          form.image === preset.url
                            ? 'border-[#b4f02e]'
                            : 'border-white/10 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Description *
                  </label>
                  <textarea
                    rows="2"
                    required
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500 resize-none"
                  />
                </div>

                {/* Specifications & Category-Specific Variations */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Specifications (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={form.specs}
                      onChange={(e) => setForm({ ...form, specs: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Color Swatches Hex (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={form.colors}
                      onChange={(e) => setForm({ ...form, colors: e.target.value })}
                      placeholder="#17191f, #e2e8f0"
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Size Variations (optional)
                    </label>
                    <input
                      type="text"
                      value={form.sizes}
                      onChange={(e) => setForm({ ...form, sizes: e.target.value })}
                      placeholder="e.g. S, M, L, XL or US 9, US 10"
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Model Variations (optional)
                    </label>
                    <input
                      type="text"
                      value={form.models}
                      onChange={(e) => setForm({ ...form, models: e.target.value })}
                      placeholder="e.g. Standard, Pro Edition"
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Storage Variations (optional)
                    </label>
                    <input
                      type="text"
                      value={form.storage}
                      onChange={(e) => setForm({ ...form, storage: e.target.value })}
                      placeholder="e.g. 128GB, 256GB, 512GB"
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.archived}
                    onChange={(e) => setForm({ ...form, archived: e.target.checked })}
                    className="w-4 h-4 rounded accent-[#b4f02e]"
                  />
                  <span>Archive product (hide from public customer storefront)</span>
                </label>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Safe Delete / Archive Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={`Remove "${confirmTarget?.name}"?`}
        description="If this product has been purchased in historical orders, it will be safely archived to preserve order records. Otherwise, it will be permanently deleted."
        confirmLabel="Remove Product"
        busy={confirmBusy}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={executeDelete}
      />
    </div>
  );
}
