import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DollarSign,
  Clock,
  Truck,
  Package,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Users,
} from 'lucide-react';
import StatsCard from '../components/StatsCard';
import { useStore } from '../../context/StoreContext';
import {
  adminFetchStats,
  adminFetchOrders,
  adminUpdateOrderStatus,
  adminUpdateProduct,
  resolveAssetUrl,
} from '../../services/api';

export default function Dashboard() {
  const navigate = useNavigate();
  const { refreshProducts, notify } = useStore();
  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [s, o] = await Promise.all([adminFetchStats(), adminFetchOrders('all')]);
      setStats(s);
      setOrders(o);
    } catch (err) {
      notify(err.message || 'Could not load dashboard metrics', 'info');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleQuickVerify = async (order) => {
    try {
      await adminUpdateOrderStatus(order.id, {
        status: 'verified',
        deliveryNotes: 'Verified by Admin — preparing shipment',
      });
      notify(`Order ${order.orderNumber} verified!`);
      loadDashboard();
    } catch (err) {
      notify(err.message, 'info');
    }
  };

  const handleQuickRestock = async (item) => {
    try {
      await adminUpdateProduct(item.id, { ...item, stock: Number(item.stock) + 15 });
      notify(`Added +15 stock to "${item.name}"`);
      await Promise.all([refreshProducts(), loadDashboard()]);
    } catch (err) {
      notify(err.message, 'info');
    }
  };

  const pendingOrders = orders.filter((o) => o.status === 'pending_verification');

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Executive Overview</h1>
        <p className="text-sm text-slate-400 mt-1">
          Real-time sales revenue, order verification queue, and inventory health.
        </p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="Total Sales Revenue"
          value={`$${(stats?.revenue ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
          subtitle={`$${(stats?.paidRevenue ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} settled payments`}
          icon={DollarSign}
          onClick={() => navigate('/admin/reports')}
        />
        <StatsCard
          title="Pending Verification"
          value={stats?.orders?.pendingVerification ?? 0}
          subtitle="Click to verify & dispatch orders"
          icon={Clock}
          accentClass="text-amber-300 bg-amber-500/15 border-amber-400/30"
          onClick={() => navigate('/admin/orders')}
        />
        <StatsCard
          title="Catalog & Stock"
          value={`${stats?.products?.total ?? 0} Products`}
          subtitle={`${stats?.products?.categories ?? 0} categories • ${stats?.products?.lowStockCount ?? 0} low stock`}
          icon={Package}
          accentClass="text-sky-300 bg-sky-500/15 border-sky-400/30"
          onClick={() => navigate('/admin/products')}
        />
        <StatsCard
          title="Customer Accounts"
          value={stats?.customers?.total ?? 0}
          subtitle={`${stats?.support?.openTickets ?? 0} open support tickets`}
          icon={Users}
          accentClass="text-emerald-300 bg-emerald-500/15 border-emerald-400/30"
          onClick={() => navigate('/admin/customers')}
        />
      </div>

      {/* Delivery Pipeline Bar */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Truck className="w-4 h-4 text-sky-400" /> Order Fulfillment Pipeline
          </h2>
          <button
            onClick={() => navigate('/admin/orders')}
            className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
          >
            Open Orders Manager →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            {
              label: '1. Pending Verify',
              count: orders.filter((o) => o.status === 'pending_verification').length,
              cls: 'border-amber-400/30 bg-amber-500/10 text-amber-300',
            },
            {
              label: '2. Verified',
              count: orders.filter((o) => o.status === 'verified').length,
              cls: 'border-sky-400/30 bg-sky-500/10 text-sky-300',
            },
            {
              label: '3. Shipped',
              count: orders.filter((o) => o.status === 'shipped').length,
              cls: 'border-indigo-400/30 bg-indigo-500/10 text-indigo-300',
            },
            {
              label: '4. Out for Delivery',
              count: orders.filter((o) => o.status === 'out_for_delivery').length,
              cls: 'border-purple-400/30 bg-purple-500/10 text-purple-300',
            },
            {
              label: '5. Delivered',
              count: orders.filter((o) => o.status === 'delivered').length,
              cls: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300',
            },
          ].map((st) => (
            <div
              key={st.label}
              onClick={() => navigate('/admin/orders')}
              className={`p-4 rounded-xl border cursor-pointer transition-transform hover:-translate-y-0.5 ${st.cls}`}
            >
              <p className="text-xs font-semibold opacity-85">{st.label}</p>
              <p className="text-2xl font-bold mt-1">{loading ? '—' : st.count}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom 2 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#b4f02e]" />
            Orders Awaiting Admin Verification ({pendingOrders.length})
          </h3>

          {pendingOrders.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              All incoming customer orders have been verified.
            </p>
          ) : (
            <div className="space-y-3">
              {pendingOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-4 rounded-xl bg-[#0b1528] border border-white/10 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-sky-300">
                        {ord.orderNumber}
                      </span>
                      <span className="text-xs text-slate-400">• {ord.customer.fullName}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {ord.items.length} item(s) •{' '}
                      <strong className="text-white">${ord.total.toFixed(2)}</strong> (
                      {ord.paymentStatus}) • {ord.customer.city}
                    </p>
                  </div>
                  <button
                    onClick={() => handleQuickVerify(ord)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verify Now
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 glass-card rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            Low-Stock Alerts (≤ 10 units)
          </h3>

          {(stats?.products?.lowStockItems || []).length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              All catalog SKUs have healthy stock levels.
            </p>
          ) : (
            <div className="space-y-3">
              {stats.products.lowStockItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-[#0b1528] border border-white/10 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={resolveAssetUrl(item.image)}
                      alt={item.name}
                      className="w-10 h-10 rounded-lg object-cover bg-slate-900 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{item.name}</p>
                      <p className="text-[11px] text-rose-300">{item.stock} units remaining</p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleQuickRestock(item)}
                    className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-400/30 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    +15 Stock
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
