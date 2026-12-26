import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Boxes,
  Search,
  AlertTriangle,
  PackageX,
  History,
  SlidersHorizontal,
  X,
  AlertCircle,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import {
  adminFetchInventory,
  adminAdjustInventory,
  resolveAssetUrl,
} from '../../shared/api/api';

const ADJUSTMENT_REASONS = [
  { value: 'restock', label: 'Supplier Restock / Inbound Shipment' },
  { value: 'inventory_audit', label: 'Physical Inventory Audit Count' },
  { value: 'damaged_or_loss', label: 'Damaged / Defective Write-Off' },
  { value: 'return_restock', label: 'Customer Return Restocked' },
  { value: 'manual_adjustment', label: 'Manual Administrative Adjustment' },
];

export default function Inventory() {
  const { refreshProducts, notify } = useStore();

  const [inventoryData, setInventoryData] = useState({
    lowStockThreshold: 10,
    summary: { totalSkus: 0, totalUnits: 0, lowStockCount: 0, outOfStockCount: 0 },
    products: [],
    movements: [],
  });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [historyProductId, setHistoryProductId] = useState('');

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    mode: 'delta',
    quantity: '10',
    reason: 'restock',
    note: '',
  });
  const [adjustError, setAdjustError] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetchInventory(
        historyProductId ? { productId: historyProductId } : {}
      );
      setInventoryData({
        lowStockThreshold: res.lowStockThreshold || 10,
        summary: res.summary || {},
        products: Array.isArray(res.products) ? res.products : [],
        movements: Array.isArray(res.movements) ? res.movements : [],
      });
    } catch (err) {
      notify(err.message || 'Could not load inventory', 'info');
    } finally {
      setLoading(false);
    }
  }, [historyProductId, notify]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const thresh = inventoryData.lowStockThreshold || 10;
    return inventoryData.products
      .filter((p) => !p.archived)
      .filter((p) => {
        const matchesQ =
          !q ||
          p.name.toLowerCase().includes(q) ||
          String(p.sku || '').toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q);
        if (!matchesQ) return false;
        if (stockFilter === 'out_of_stock') return p.stock <= 0;
        if (stockFilter === 'low_stock') return p.stock > 0 && p.stock <= thresh;
        if (stockFilter === 'healthy') return p.stock > thresh;
        return true;
      });
  }, [inventoryData.products, inventoryData.lowStockThreshold, search, stockFilter]);

  const openAdjustModal = (prod) => {
    setAdjustTarget(prod);
    setAdjustForm({
      mode: 'delta',
      quantity: '10',
      reason: 'restock',
      note: '',
    });
    setAdjustError('');
  };

  const previewResultStock = useMemo(() => {
    if (!adjustTarget) return 0;
    const qty = Number(adjustForm.quantity);
    if (!Number.isFinite(qty)) return adjustTarget.stock;
    return adjustForm.mode === 'set'
      ? Math.trunc(qty)
      : Number(adjustTarget.stock || 0) + Math.trunc(qty);
  }, [adjustTarget, adjustForm.mode, adjustForm.quantity]);

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setAdjustError('');

    const qty = Number(adjustForm.quantity);
    if (!Number.isFinite(qty) || !Number.isInteger(qty)) {
      setAdjustError('Enter a whole integer quantity (e.g. 15 or -3).');
      return;
    }
    if (previewResultStock < 0) {
      setAdjustError(
        `Negative inventory is not allowed (resulting stock would be ${previewResultStock}).`
      );
      return;
    }

    setAdjustBusy(true);
    try {
      await adminAdjustInventory({
        productId: adjustTarget.id,
        mode: adjustForm.mode,
        quantity: qty,
        reason: adjustForm.reason,
        note: adjustForm.note.trim(),
      });
      notify(`Updated stock for "${adjustTarget.name}" to ${previewResultStock} units`);
      setAdjustTarget(null);
      await Promise.all([loadInventory(), refreshProducts()]);
    } catch (err) {
      setAdjustError(err.message || 'Stock adjustment failed');
    } finally {
      setAdjustBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Inventory Management</h1>
        <p className="text-sm text-slate-400 mt-1">
          Transaction-safe SKU stock adjustments, variation tracking, low-stock monitoring, and
          immutable movement logs.
        </p>
      </div>

      {/* Inventory Health Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-5 border border-white/10">
          <p className="text-xs font-semibold uppercase text-slate-400">Active SKUs</p>
          <p className="text-2xl font-bold text-white mt-1">
            {inventoryData.summary.totalSkus ?? 0}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-5 border border-white/10">
          <p className="text-xs font-semibold uppercase text-slate-400">Total Units in Stock</p>
          <p className="text-2xl font-bold text-[#b4f02e] mt-1">
            {inventoryData.summary.totalUnits ?? 0}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-5 border border-amber-400/25">
          <p className="text-xs font-semibold uppercase text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> Low Stock (≤{' '}
            {inventoryData.lowStockThreshold})
          </p>
          <p className="text-2xl font-bold text-amber-300 mt-1">
            {inventoryData.summary.lowStockCount ?? 0}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-5 border border-rose-400/25">
          <p className="text-xs font-semibold uppercase text-rose-300 flex items-center gap-1.5">
            <PackageX className="w-3.5 h-3.5" /> Out of Stock
          </p>
          <p className="text-2xl font-bold text-rose-300 mt-1">
            {inventoryData.summary.outOfStockCount ?? 0}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card rounded-2xl p-4 border border-white/10 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by SKU code, product name, or category..."
            className="w-full bg-[#0b1322] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-sky-500"
          />
        </div>

        {[
          { id: 'all', label: 'All SKUs' },
          { id: 'low_stock', label: 'Low Stock' },
          { id: 'out_of_stock', label: 'Out of Stock' },
          { id: 'healthy', label: 'Healthy Stock' },
        ].map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setStockFilter(pill.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
              stockFilter === pill.id
                ? 'bg-sky-500 text-white border-sky-400'
                : 'bg-[#0b1322] text-slate-300 border-white/10 hover:text-white'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* SKU Stock Table */}
      <div className="glass-card rounded-2xl overflow-hidden border border-white/10">
        {loading ? (
          <p className="p-10 text-center text-sm text-slate-400">Loading SKU inventory...</p>
        ) : filteredProducts.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-400">
            No products match the selected stock filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400 bg-white/[0.02]">
                  <th className="py-3.5 px-4">SKU & Product</th>
                  <th className="py-3.5 px-4">Variations Supported</th>
                  <th className="py-3.5 px-4">Current Stock</th>
                  <th className="py-3.5 px-4 text-right">Stock Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredProducts.map((prod) => {
                  const v = prod.variations || {};
                  const vTags = [
                    ...(v.sizes || []),
                    ...(v.models || []),
                    ...(v.storage || []),
                  ];
                  const isOut = prod.stock <= 0;
                  const isLow = !isOut && prod.stock <= inventoryData.lowStockThreshold;

                  return (
                    <tr key={prod.id} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={resolveAssetUrl(prod.image)}
                            alt={prod.name}
                            className="w-11 h-11 rounded-xl object-cover shrink-0"
                          />
                          <div>
                            <p className="font-bold text-white">{prod.name}</p>
                            <p className="text-xs text-slate-400">
                              <span className="font-mono text-sky-300">{prod.sku}</span> •{' '}
                              {prod.category}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(prod.colors || []).map((hex) => (
                            <span
                              key={hex}
                              title={hex}
                              className="w-3.5 h-3.5 rounded-full border border-white/40"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                          {vTags.length > 0 ? (
                            <span className="text-slate-300 ml-1">
                              {vTags.slice(0, 4).join(', ')}
                              {vTags.length > 4 ? ` +${vTags.length - 4}` : ''}
                            </span>
                          ) : (
                            <span className="text-slate-400 ml-1">Shared SKU pool</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-3 py-1 rounded-lg text-xs font-bold border ${
                            isOut
                              ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                              : isLow
                                ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                          }`}
                        >
                          {isOut ? '0 (Out of Stock)' : `${prod.stock} units`}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openAdjustModal(prod)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] text-xs font-bold cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" /> Adjust Stock
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setHistoryProductId((prev) =>
                                Number(prev) === prod.id ? '' : String(prod.id)
                              )
                            }
                            className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                              Number(historyProductId) === prod.id
                                ? 'bg-sky-500/20 text-sky-300 border-sky-400/40'
                                : 'bg-white/5 text-slate-300 border-white/10 hover:text-white'
                            }`}
                          >
                            History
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

      {/* Stock Movement History Audit Trail */}
      <div className="glass-card rounded-2xl p-6 border border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-sky-400" /> Stock Movement History (
            {inventoryData.movements.length})
          </h2>
          {historyProductId && (
            <button
              type="button"
              onClick={() => setHistoryProductId('')}
              className="text-xs font-bold text-[#b4f02e] hover:underline cursor-pointer"
            >
              Show All SKUs
            </button>
          )}
        </div>

        {inventoryData.movements.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            No stock movement events recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Product & SKU</th>
                  <th className="py-2.5 px-3">Change</th>
                  <th className="py-2.5 px-3">Stock Transition</th>
                  <th className="py-2.5 px-3">Reason & Note</th>
                  <th className="py-2.5 px-3">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {inventoryData.movements.map((m) => (
                  <tr key={m.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3 font-mono text-slate-400">{m.createdAt}</td>
                    <td className="py-2.5 px-3">
                      <span className="font-bold text-white">{m.productName}</span>
                      <span className="font-mono text-sky-300 ml-1.5">({m.sku})</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`font-mono font-bold px-2 py-0.5 rounded ${
                          m.changeQty > 0
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : m.changeQty < 0
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {m.changeQty > 0 ? `+${m.changeQty}` : m.changeQty}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300">
                      {m.previousStock} → <strong className="text-white">{m.newStock}</strong>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">
                      <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-white/5 text-sky-300 mr-1.5">
                        {m.reason.replace(/_/g, ' ')}
                      </span>
                      {m.note}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400">{m.adminName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Adjust Stock Modal */}
      <AnimatePresence>
        {adjustTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAdjustTarget(null)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full max-w-md bg-[#091224] border border-white/15 rounded-3xl p-6 sm:p-7 space-y-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-mono text-sky-400">{adjustTarget.sku}</span>
                  <h3 className="text-lg font-bold text-white">{adjustTarget.name}</h3>
                  <p className="text-xs text-slate-400">
                    Current Stock: <strong className="text-white">{adjustTarget.stock} units</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {adjustError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{adjustError}</span>
                </div>
              )}

              <form onSubmit={handleAdjustSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustForm({ ...adjustForm, mode: 'delta', quantity: '10' })}
                    className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      adjustForm.mode === 'delta'
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#0e1a32] border-white/10 text-slate-300'
                    }`}
                  >
                    Add / Deduct (+/-)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAdjustForm({
                        ...adjustForm,
                        mode: 'set',
                        quantity: String(adjustTarget.stock),
                      })
                    }
                    className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      adjustForm.mode === 'set'
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#0e1a32] border-white/10 text-slate-300'
                    }`}
                  >
                    Set Exact Stock
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {adjustForm.mode === 'set'
                      ? 'New Exact Quantity *'
                      : 'Adjustment Delta (use negative to deduct) *'}
                  </label>
                  <input
                    type="number"
                    required
                    value={adjustForm.quantity}
                    onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
                    className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-sky-500"
                  />
                  <p
                    className={`text-xs mt-1 font-semibold ${
                      previewResultStock < 0 ? 'text-rose-400' : 'text-[#b4f02e]'
                    }`}
                  >
                    Resulting Stock: {previewResultStock} units
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Reason for Adjustment *
                  </label>
                  <select
                    value={adjustForm.reason}
                    onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                    className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
                  >
                    {ADJUSTMENT_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Audit Note (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. PO #2026-441 warehouse batch"
                    value={adjustForm.note}
                    onChange={(e) => setAdjustForm({ ...adjustForm, note: e.target.value })}
                    className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setAdjustTarget(null)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 text-xs font-bold text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={adjustBusy || previewResultStock < 0}
                    className="px-5 py-2.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {adjustBusy ? 'Recording...' : 'Confirm Adjustment'}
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
