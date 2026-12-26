import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  DollarSign,
  ShoppingCart,
  Users,
  Package,
  AlertTriangle,
  PackageX,
  Clock,
  CheckCircle2,
  TrendingUp,
  BarChart3,
  ArrowRight,
  FolderTree,
} from 'lucide-react';
import StatsCard from '../components/StatsCard';
import { useStore } from '../../shared/contexts/StoreContext';
import { adminFetchStats, resolveAssetUrl } from '../../shared/api/api';

const DATE_RANGES = [
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: '90d', label: 'Last 90 Days' },
  { id: 'all', label: 'All Time' },
];

const STATUS_BADGE = {
  pending_verification: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  verified: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  shipped: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30',
  out_for_delivery: 'bg-purple-500/15 text-purple-300 border-purple-400/30',
  delivered: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  cancelled: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { siteSettings, notify } = useStore();
  const currency = siteSettings?.currency_symbol || '$';

  const [range, setRange] = useState('30d');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await adminFetchStats(range);
      setStats(res);
    } catch (err) {
      const msg = err.message || 'Could not load dashboard statistics';
      setErrorMsg(msg);
      notify(msg, 'info');
    } finally {
      setLoading(false);
    }
  }, [range, notify]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const trends = stats?.trends || [];
  const maxTrendRev = Math.max(1, ...trends.map((t) => Number(t.revenue) || 0));
  const maxTrendOrders = Math.max(1, ...trends.map((t) => Number(t.totalOrders) || 0));
  const maxCatRev = Math.max(
    1,
    ...(stats?.topCategories || []).map((c) => Number(c.revenue) || 0)
  );

  return (
    <div className="space-y-8">
      {/* Header & Date-Range Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Admin Dashboard Overview</h1>
          <p className="text-sm text-slate-400 mt-1">
            Live SQLite-driven store performance, order trends, inventory alerts, and customer
            activity.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#0b1322] p-1 rounded-xl border border-white/10">
          {DATE_RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                range === r.id
                  ? 'bg-[#b4f02e] text-[#04101d]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* 8 Real Database KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatsCard
          title="Total Revenue"
          value={
            loading
              ? '—'
              : `${currency}${(stats?.revenue ?? 0).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                })}`
          }
          subtitle={`${currency}${(stats?.paidRevenue ?? 0).toLocaleString('en-US', {
            minimumFractionDigits: 2,
          })} verified paid`}
          icon={DollarSign}
          onClick={() => navigate('/admin/orders')}
        />

        <StatsCard
          title="Total Orders"
          value={loading ? '—' : stats?.orders?.total ?? 0}
          subtitle={`${currency}${(stats?.rangeRevenue ?? 0).toFixed(2)} in selected period`}
          icon={ShoppingCart}
          accentClass="text-sky-300 bg-sky-500/15 border-sky-400/30"
          onClick={() => navigate('/admin/orders')}
        />

        <StatsCard
          title="Total Customers"
          value={loading ? '—' : stats?.customers?.total ?? 0}
          subtitle={`${stats?.support?.openTickets ?? 0} open support ticket(s)`}
          icon={Users}
          accentClass="text-emerald-300 bg-emerald-500/15 border-emerald-400/30"
          onClick={() => navigate('/admin/customers')}
        />

        <StatsCard
          title="Total Products"
          value={loading ? '—' : stats?.products?.total ?? 0}
          subtitle={`${stats?.products?.categories ?? 0} active categories${
            stats?.products?.archived ? ` • ${stats.products.archived} archived` : ''
          }`}
          icon={Package}
          accentClass="text-cyan-300 bg-cyan-500/15 border-cyan-400/30"
          onClick={() => navigate('/admin/products')}
        />

        <StatsCard
          title="Pending Orders"
          value={loading ? '—' : stats?.orders?.pending ?? 0}
          subtitle={`${stats?.orders?.pendingVerification ?? 0} awaiting verification`}
          icon={Clock}
          accentClass="text-amber-300 bg-amber-500/15 border-amber-400/30"
          onClick={() => navigate('/admin/orders')}
        />

        <StatsCard
          title="Completed Orders"
          value={loading ? '—' : stats?.orders?.completed ?? 0}
          subtitle={`${stats?.orders?.cancelled ?? 0} cancelled order(s)`}
          icon={CheckCircle2}
          accentClass="text-emerald-300 bg-emerald-500/15 border-emerald-400/30"
          onClick={() => navigate('/admin/orders')}
        />

        <StatsCard
          title="Low-Stock Products"
          value={loading ? '—' : stats?.products?.lowStockCount ?? 0}
          subtitle={`Threshold: ≤ ${stats?.lowStockThreshold ?? 10} units`}
          icon={AlertTriangle}
          accentClass="text-amber-300 bg-amber-500/15 border-amber-400/30"
          onClick={() => navigate('/admin/inventory')}
        />

        <StatsCard
          title="Out-of-Stock Products"
          value={loading ? '—' : stats?.products?.outOfStockCount ?? 0}
          subtitle="Click to restock inventory"
          icon={PackageX}
          accentClass="text-rose-300 bg-rose-500/15 border-rose-400/30"
          onClick={() => navigate('/admin/inventory')}
        />
      </div>

      {/* Charts Row: Revenue Chart + Order Trends Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Revenue Chart */}
        <div className="lg:col-span-7 glass-card rounded-2xl p-6 border border-white/10 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#b4f02e]" /> Revenue Performance (
                {DATE_RANGES.find((d) => d.id === range)?.label})
              </h2>
              <p className="text-xs text-slate-400">
                Period Total: {currency}
                {(stats?.rangeRevenue ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="h-48 flex items-center justify-center text-xs text-slate-400">
              Loading revenue series...
            </div>
          ) : trends.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-slate-400 bg-[#0b1426] rounded-xl border border-white/5">
              No orders recorded in this date window. Switch to &ldquo;All Time&rdquo; to view full
              history.
            </div>
          ) : (
            <div className="h-52 flex items-end gap-2.5 pt-6 px-2 bg-[#0b1426] rounded-2xl border border-white/5 overflow-x-auto">
              {trends.map((pt) => {
                const heightPct = Math.max(8, Math.round((pt.revenue / maxTrendRev) * 100));
                return (
                  <div
                    key={pt.day}
                    className="flex-1 min-w-[44px] h-full flex flex-col justify-end items-center gap-1.5 pb-2 group"
                  >
                    <span className="text-[10px] font-mono text-[#b4f02e] opacity-85 group-hover:opacity-100">
                      {currency}
                      {Math.round(pt.revenue)}
                    </span>
                    <div className="w-full max-w-[34px] h-32 flex items-end">
                      <div
                        className="w-full rounded-t-lg bg-gradient-to-t from-sky-500 to-[#b4f02e] transition-all"
                        style={{ height: `${heightPct}%` }}
                        title={`${pt.day}: ${currency}${pt.revenue.toFixed(2)} (${pt.validOrders} orders)`}
                      />
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {pt.day ? pt.day.slice(5) : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Order Trends Chart */}
        <div className="lg:col-span-5 glass-card rounded-2xl p-6 border border-white/10 space-y-4">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-400" /> Order Volume Trends
            </h2>
            <p className="text-xs text-slate-400">Daily placed vs. completed orders</p>
          </div>

          {loading ? (
            <div className="h-48 flex items-center justify-center text-xs text-slate-400">
              Loading order trends...
            </div>
          ) : trends.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-slate-400 bg-[#0b1426] rounded-xl border border-white/5">
              No order activity in selected date window.
            </div>
          ) : (
            <div className="space-y-3 max-h-52 overflow-y-auto pr-1">
              {trends.map((pt) => {
                const totalPct = Math.max(8, Math.round((pt.totalOrders / maxTrendOrders) * 100));
                const compPct =
                  pt.totalOrders > 0
                    ? Math.round((pt.completedOrders / maxTrendOrders) * 100)
                    : 0;
                return (
                  <div key={pt.day} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-mono text-slate-300">{pt.day}</span>
                      <span className="text-slate-400">
                        <strong className="text-white">{pt.totalOrders}</strong> orders •{' '}
                        <span className="text-emerald-300">{pt.completedOrders} delivered</span>
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-white/[0.06] overflow-hidden relative">
                      <div
                        className="h-full rounded-full bg-sky-500/60"
                        style={{ width: `${totalPct}%` }}
                      />
                      {compPct > 0 && (
                        <div
                          className="h-full rounded-full bg-[#b4f02e] absolute top-0 left-0"
                          style={{ width: `${compPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Orders Table */}
      <div className="glass-card rounded-2xl border border-white/10 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-white/10 flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Recent Customer Orders</h2>
          <Link
            to="/admin/orders"
            className="text-xs font-bold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1"
          >
            Manage All Orders <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {(stats?.recentOrders || []).length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">No orders placed yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400 bg-white/[0.02]">
                  <th className="py-3 px-4">Order Ref</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {stats.recentOrders.map((ord) => (
                  <tr
                    key={ord.id}
                    onClick={() => navigate(`/admin/orders?search=${ord.orderNumber}`)}
                    className="hover:bg-white/[0.03] cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-sky-300">
                      {ord.orderNumber}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-white">{ord.customer?.fullName}</p>
                      <p className="text-xs text-slate-400">{ord.customer?.email}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400">{ord.createdAt}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                          STATUS_BADGE[ord.status] || STATUS_BADGE.pending_verification
                        }`}
                      >
                        {ord.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs uppercase font-bold text-slate-300">
                      {ord.paymentStatus}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-[#b4f02e]">
                      {currency}
                      {Number(ord.total).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bottom 3 Panels: Best Sellers, Top Categories, Low-Stock Alerts & Recent Customers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Best-Selling Products */}
        <div className="lg:col-span-6 glass-card rounded-2xl p-6 border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-[#b4f02e]" /> Best-Selling Products
            </h2>
            <Link to="/admin/products" className="text-xs font-semibold text-sky-400">
              Catalog →
            </Link>
          </div>

          {(stats?.bestSellers || []).length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No product sales recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {stats.bestSellers.map((bp) => (
                <div
                  key={`${bp.productId}-${bp.name}`}
                  className="p-3 rounded-xl bg-[#0b1426] border border-white/10 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={resolveAssetUrl(bp.image)}
                      alt={bp.name}
                      className="w-11 h-11 rounded-lg object-cover bg-slate-900 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{bp.name}</p>
                      <p className="text-slate-400">
                        {bp.category} {bp.sku ? `• ${bp.sku}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-[#b4f02e]">
                      {currency}
                      {bp.revenue.toFixed(2)}
                    </p>
                    <p className="text-slate-400">{bp.unitsSold} sold</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Product Categories */}
        <div className="lg:col-span-6 glass-card rounded-2xl p-6 border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <FolderTree className="w-4 h-4 text-sky-400" /> Top Product Categories
            </h2>
            <Link to="/admin/categories" className="text-xs font-semibold text-sky-400">
              Manage →
            </Link>
          </div>

          <div className="space-y-3.5">
            {(stats?.topCategories || []).slice(0, 6).map((cat) => {
              const pct =
                cat.revenue > 0 ? Math.max(8, Math.round((cat.revenue / maxCatRev) * 100)) : 4;
              return (
                <div key={cat.category} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-bold text-white">
                      {cat.category}{' '}
                      <span className="text-slate-400 font-normal">
                        ({cat.productCount} SKUs • {cat.unitsSold} sold)
                      </span>
                    </span>
                    <span className="font-mono font-bold text-[#b4f02e]">
                      {currency}
                      {cat.revenue.toFixed(2)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-[#b4f02e]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Low-Stock Alerts + Recent Customer Registrations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 glass-card rounded-2xl p-6 border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" /> Low & Out-of-Stock Alerts
            </h2>
            <Link to="/admin/inventory" className="text-xs font-bold text-[#b4f02e]">
              Restock in Inventory →
            </Link>
          </div>

          {(stats?.products?.lowStockItems || []).length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              All active SKUs are stocked above threshold ({stats?.lowStockThreshold ?? 10} units).
            </p>
          ) : (
            <div className="space-y-2.5">
              {stats.products.lowStockItems.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-[#0b1426] border border-white/10 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={resolveAssetUrl(item.image)}
                      alt={item.name}
                      className="w-10 h-10 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{item.name}</p>
                      <p className="text-slate-400 font-mono text-[11px]">{item.sku}</p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg font-bold border shrink-0 ${
                      item.stock <= 0
                        ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                        : 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                    }`}
                  >
                    {item.stock <= 0 ? 'Out of Stock' : `${item.stock} left`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 glass-card rounded-2xl p-6 border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" /> Recent Customer Registrations
            </h2>
            <Link to="/admin/customers" className="text-xs font-semibold text-sky-400">
              All Customers →
            </Link>
          </div>

          {(stats?.customers?.recent || []).length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No registered customers yet.</p>
          ) : (
            <div className="space-y-2.5">
              {stats.customers.recent.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-[#0b1426] border border-white/10 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">{c.name}</p>
                    <p className="text-slate-400 truncate">
                      {c.email} • Joined {c.createdAt?.slice(0, 10)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        c.active
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {c.active ? 'Active' : 'Suspended'}
                    </span>
                    <p className="text-slate-400 mt-0.5">{c.orderCount} order(s)</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
