import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  CreditCard,
  Tag,
  Trash2,
  Sparkles,
  Package,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { formatPromoBadge } from '../../shared/utils/productHelpers';
import {
  adminFetchReports,
  adminFetchPromos,
  adminCreatePromo,
  adminTogglePromo,
  adminDeletePromo,
  adminUpdateSettings,
  resolveAssetUrl,
} from '../../shared/api/api';

export default function Reports() {
  const { siteSettings, currencySymbol, refreshProducts, refreshSettings, notify } = useStore();
  const currency = currencySymbol || siteSettings?.currency_symbol || '$';
  const [reports, setReports] = useState(null);
  const [promos, setPromos] = useState([]);
  const [promoForm, setPromoForm] = useState({ code: '', discountPercent: '15', minOrder: '0' });
  const [shippingThreshold, setShippingThreshold] = useState(
    siteSettings.free_shipping_threshold || '150'
  );

  const loadReports = useCallback(async () => {
    try {
      const [rep, pr] = await Promise.all([adminFetchReports(), adminFetchPromos()]);
      setReports(rep);
      setPromos(pr);
    } catch (err) {
      notify(err.message || 'Could not load reports', 'info');
    }
  }, [notify]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    setShippingThreshold(siteSettings.free_shipping_threshold || '150');
  }, [siteSettings]);

  const handleExportCsv = () => {
    if (!reports) return;
    const rows = [
      ['Category', 'Units Sold', 'Revenue ($)'],
      ...(reports.salesByCategory || []).map((r) => [r.category, r.unitsSold, r.revenue]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aurexa-sales-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notify('Downloaded CSV sales report!');
  };

  const handleAddPromo = async (e) => {
    e.preventDefault();
    try {
      await adminCreatePromo({
        code: promoForm.code,
        discountPercent: Number(promoForm.discountPercent),
        minOrder: Number(promoForm.minOrder) || 0,
      });
      setPromoForm({ code: '', discountPercent: '15', minOrder: '0' });
      await Promise.all([loadReports(), refreshProducts()]);
      notify('Promo code created and published to Storefront!');
    } catch (err) {
      notify(err.message, 'info');
    }
  };

  const handleSaveShipping = async (e) => {
    e.preventDefault();
    try {
      await adminUpdateSettings({
        free_shipping_threshold: String(Number(shippingThreshold) || 0),
      });
      await refreshSettings();
      notify('Updated storewide free-shipping threshold!');
    } catch (err) {
      notify(err.message, 'info');
    }
  };

  const maxCatRevenue = Math.max(
    1,
    ...(reports?.salesByCategory || []).map((c) => Number(c.revenue) || 0)
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            Reports, Analytics & Promos
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Category sales breakdown, payment settlement metrics, inventory valuation, and promo
            campaigns.
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold cursor-pointer"
        >
          <Download className="w-4 h-4" /> Export Sales CSV
        </button>
      </div>

      {/* Valuation Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs text-slate-400 uppercase font-semibold">Inventory Retail Value</p>
          <p className="text-2xl font-bold text-white mt-1">
            $
            {(reports?.inventoryValuation?.retailValue ?? 0).toLocaleString('en-US', {
              minimumFractionDigits: 2,
            })}
          </p>
          <p className="text-xs text-sky-300 mt-1">
            {reports?.inventoryValuation?.totalUnits ?? 0} total units across{' '}
            {reports?.inventoryValuation?.totalSkus ?? 0} SKUs
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs text-slate-400 uppercase font-semibold">Active Promo Campaigns</p>
          <p className="text-2xl font-bold text-[#b4f02e] mt-1">
            {promos.filter((p) => p.active).length} Live Codes
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {promos.reduce((s, p) => s + p.usageCount, 0)} redemptions recorded
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs text-slate-400 uppercase font-semibold">Newsletter Club</p>
          <p className="text-2xl font-bold text-white mt-1">
            {reports?.newsletterSubscribers ?? 0} Subscribers
          </p>
          <p className="text-xs text-emerald-300 mt-1">Captured from homepage signup</p>
        </div>
      </div>

      {/* Analytics Row: Revenue by Category + Payment Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#b4f02e]" /> Revenue by Category
          </h2>

          {(reports?.salesByCategory || []).length === 0 ? (
            <p className="text-sm text-slate-400 py-6">No completed sales recorded yet.</p>
          ) : (
            <div className="space-y-4">
              {reports.salesByCategory.map((item) => {
                const pct = Math.round((Number(item.revenue) / maxCatRevenue) * 100);
                return (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-white">
                        {item.category} ({item.unitsSold} sold)
                      </span>
                      <span className="font-mono font-bold text-[#b4f02e]">
                        ${Number(item.revenue).toFixed(2)}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-[#b4f02e]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 glass-card rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-sky-400" /> Payment Gateway Breakdown
          </h2>

          <div className="space-y-2.5">
            {(reports?.paymentBreakdown || []).map((pm, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-[#0b1426] border border-white/10 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-bold text-white">{pm.method}</p>
                  <p className="text-slate-400">
                    {pm.count} transaction(s) •{' '}
                    <span className="uppercase font-semibold text-emerald-300">{pm.status}</span>
                  </p>
                </div>
                <span className="font-mono font-bold text-sm text-white">
                  ${Number(pm.totalAmount).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Selling Products */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <Package className="w-4 h-4 text-[#b4f02e]" /> Top-Selling Products
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(reports?.topProducts || []).map((tp) => (
            <div
              key={tp.name}
              className="p-3.5 rounded-xl bg-[#0b1426] border border-white/10 flex items-center gap-3"
            >
              <img
                src={resolveAssetUrl(tp.image)}
                alt={tp.name}
                className="w-12 h-12 rounded-lg object-cover bg-slate-900 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{tp.name}</p>
                <p className="text-xs text-slate-400">
                  {tp.unitsSold} sold •{' '}
                  <strong className="text-[#b4f02e]">${Number(tp.revenue).toFixed(2)}</strong>
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Promo Codes & Free-Shipping Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 glass-card rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#b4f02e]" /> Special Offer Promo Codes
          </h2>

          <form onSubmit={handleAddPromo} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="CODE (e.g. FLASH25)"
              value={promoForm.code}
              onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })}
              className="bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
            />
            <input
              type="number"
              required
              min="1"
              max="90"
              placeholder="% OFF"
              value={promoForm.discountPercent}
              onChange={(e) => setPromoForm({ ...promoForm, discountPercent: e.target.value })}
              className="bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
            />
            <input
              type="number"
              min="0"
              placeholder="Min Order ($)"
              value={promoForm.minOrder}
              onChange={(e) => setPromoForm({ ...promoForm, minOrder: e.target.value })}
              className="bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              className="py-2.5 px-4 rounded-xl bg-[#b4f02e] text-[#04101d] font-bold text-xs cursor-pointer"
            >
              + Create Code
            </button>
          </form>

          <div className="space-y-2.5">
            {promos.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-xl bg-[#0b1426] border border-white/10 flex items-center justify-between gap-3"
              >
                <div>
                  <span className="font-mono font-bold text-sm text-[#b4f02e]">{p.code}</span>
                  <span className="text-xs font-bold text-white ml-2">
                    {formatPromoBadge(p, currency)}
                  </span>
                  {p.minOrder > 0 && (
                    <span className="text-xs text-slate-400 ml-2">(Min {currency}{p.minOrder})</span>
                  )}
                  <span className="text-xs text-slate-500 ml-2">• {p.usageCount} uses</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      await adminTogglePromo(p.id, !p.active);
                      await Promise.all([loadReports(), refreshProducts()]);
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      p.active
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/5 text-slate-400'
                    }`}
                  >
                    {p.active ? 'Active' : 'Paused'}
                  </button>
                  <button
                    onClick={async () => {
                      await adminDeletePromo(p.id);
                      await Promise.all([loadReports(), refreshProducts()]);
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 glass-card rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-400" /> Shipping Rule
          </h2>
          <form onSubmit={handleSaveShipping} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                Free Standard Shipping Threshold ({currency})
              </label>
              <input
                type="number"
                min="0"
                value={shippingThreshold}
                onChange={(e) => setShippingThreshold(e.target.value)}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs cursor-pointer"
            >
              Update Threshold
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
