import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Pencil, Trash2, Search, Upload, X, Minus } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { BRANDS } from '../../data/products';
import {
  adminCreateProduct,
  adminUpdateProduct,
  adminDeleteProduct,
  adminUploadImage,
  resolveAssetUrl,
} from '../../services/api';

const PRESET_IMAGES = [
  { label: 'Obsidian Headphones', url: '/images/hero-obsidian.jpg' },
  { label: 'Crimson Headphones', url: '/images/hero-crimson.jpg' },
  { label: 'White Headphones', url: '/images/hero-white.svg' },
  { label: 'Silver Headphones', url: '/images/hero-silver.svg' },
  { label: 'Pro Camera', url: '/images/camera.jpg' },
  { label: 'Smart Watch', url: '/images/smartwatch.jpg' },
  { label: 'Wireless Earbuds', url: '/images/earbuds.jpg' },
  { label: 'Soundbar X1', url: '/images/soundbar.jpg' },
  { label: 'Studio Yellow', url: '/images/headphones-yellow.svg' },
  { label: 'Runner Sneakers', url: '/images/sneakers.svg' },
  { label: 'Tech Backpack', url: '/images/backpack.svg' },
  { label: 'Skincare Set', url: '/images/skincare.svg' },
  { label: 'Vitamin Serum', url: '/images/serum.svg' },
  { label: 'Smart Lamp', url: '/images/smartlamp.svg' },
  { label: 'Yoga Mat', url: '/images/yogamat.svg' },
  { label: 'Aroma Diffuser', url: '/images/diffuser.svg' },
];

const EMPTY_FORM = {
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
  specs: 'Hi-Res Certified, 2-Year Warranty, Fast Shipping',
  colors: '#17191f, #38bdf8',
};

export default function Products() {
  const { products, categories, refreshProducts, notify } = useStore();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All Categories');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const categoryOptions = useMemo(() => {
    const names = categories.map((c) => c.name);
    return Array.from(new Set(['Electronics', ...names]));
  }, [categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = catFilter === 'All Categories' || p.category === catFilter;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [products, search, catFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, category: categoryOptions[0] || 'Electronics' });
    setModalOpen(true);
  };

  const openEdit = (prod) => {
    setEditing(prod);
    setForm({
      name: prod.name,
      category: prod.category,
      brand: prod.brand,
      badge: prod.badge,
      price: String(prod.price),
      originalPrice: String(prod.originalPrice),
      stock: String(prod.stock ?? 20),
      featuredScore: String(prod.featuredScore ?? 90),
      description: prod.description,
      image: prod.image,
      specs: (prod.specs || []).join(', '),
      colors: (prod.colors || ['#17191f']).join(', '),
    });
    setModalOpen(true);
  };

  const handleUploadFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminUploadImage(file);
      setForm((prev) => ({ ...prev, image: res.imageUrl }));
      notify('Image uploaded successfully!');
    } catch (err) {
      notify(err.message || 'Image upload failed', 'info');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        price: Number(form.price),
        originalPrice:
          form.originalPrice !== '' ? Number(form.originalPrice) : Number(form.price) * 1.25,
        stock: Number(form.stock),
        featuredScore: Number(form.featuredScore) || 88,
        specs: form.specs
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        colors: form.colors
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
      };

      if (editing) {
        await adminUpdateProduct(editing.id, payload);
        notify(`Updated "${payload.name}"`);
      } else {
        await adminCreateProduct(payload);
        notify(`Added "${payload.name}" to storefront`);
      }

      setModalOpen(false);
      await refreshProducts();
    } catch (err) {
      notify(err.message || 'Failed to save product', 'info');
    } finally {
      setSaving(false);
    }
  };

  const adjustStock = async (prod, delta) => {
    try {
      const nextStock = Math.max(0, Number(prod.stock ?? 0) + delta);
      await adminUpdateProduct(prod.id, { ...prod, stock: nextStock });
      notify(`"${prod.name}" stock set to ${nextStock}`);
      await refreshProducts();
    } catch (err) {
      notify(err.message, 'info');
    }
  };

  const handleDelete = async (prod) => {
    if (!window.confirm(`Delete "${prod.name}" permanently from catalog?`)) return;
    try {
      await adminDeleteProduct(prod.id);
      notify(`Deleted "${prod.name}"`, 'info');
      await refreshProducts();
    } catch (err) {
      notify(err.message, 'info');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            Products & Inventory ({products.length})
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Add, edit, restock, or remove storefront products in real time.
          </p>
        </div>

        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm shadow-[0_6px_20px_rgba(180,240,46,0.25)] cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" /> Add New Product
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search SKU name, brand..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#0b1322] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
          />
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="bg-[#0b1322] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500 cursor-pointer"
        >
          <option value="All Categories">All Categories</option>
          {categoryOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400 bg-white/[0.02]">
                <th className="py-3.5 px-4">Product</th>
                <th className="py-3.5 px-4">Category / Brand</th>
                <th className="py-3.5 px-4">Price</th>
                <th className="py-3.5 px-4">Inventory & Stock</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm">
              {filtered.map((prod) => (
                <tr key={prod.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={resolveAssetUrl(prod.image)}
                        alt={prod.name}
                        className="w-12 h-12 rounded-xl object-cover bg-[#111c33] shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">{prod.name}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${prod.badgeColor}`}
                          >
                            {prod.badge}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 line-clamp-1 max-w-xs">
                          {prod.description}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="text-white font-medium">{prod.category}</p>
                    <p className="text-xs text-sky-400">{prod.brand}</p>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-white">${Number(prod.price).toFixed(2)}</p>
                    <p className="text-xs text-slate-500 line-through">
                      ${Number(prod.originalPrice).toFixed(2)}
                    </p>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => adjustStock(prod, -1)}
                        className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                        title="Decrease stock by 1"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg border min-w-[78px] text-center ${
                          (prod.stock ?? 20) <= 0
                            ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                            : (prod.stock ?? 20) <= 10
                              ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                        }`}
                      >
                        {prod.stock ?? 20} units
                      </span>
                      <button
                        onClick={() => adjustStock(prod, 5)}
                        className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                        title="Add 5 units"
                      >
                        +5
                      </button>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        onClick={() => openEdit(prod)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/25 text-xs font-semibold cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        onClick={() => handleDelete(prod)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-400/25 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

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
              className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#091224] border border-white/15 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-white">
                  {editing ? `Edit "${editing.name}"` : 'Add New Product'}
                </h3>
                <button
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-full hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Product Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">
                        Category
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
                        Brand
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
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Price ($) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={form.price}
                      onChange={(e) => setForm({ ...form, price: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Original ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      value={form.originalPrice}
                      onChange={(e) => setForm({ ...form, originalPrice: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Stock *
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

                {/* Image Picker */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-400">Product Image</label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uploading ? 'Uploading...' : 'Upload File'}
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
                      alt="Preview"
                      className="w-14 h-14 rounded-xl object-cover bg-[#101c34] border border-white/10 shrink-0"
                    />
                    <input
                      type="text"
                      value={form.image}
                      onChange={(e) => setForm({ ...form, image: e.target.value })}
                      className="flex-1 bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto py-1">
                    {PRESET_IMAGES.map((preset) => (
                      <button
                        type="button"
                        key={preset.url}
                        onClick={() => setForm({ ...form, image: preset.url })}
                        title={preset.label}
                        className={`w-11 h-11 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Specs (comma-separated)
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
                      Colors Hex (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={form.colors}
                      onChange={(e) => setForm({ ...form, colors: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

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
                    className="px-6 py-2.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] text-xs font-bold cursor-pointer"
                  >
                    {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
