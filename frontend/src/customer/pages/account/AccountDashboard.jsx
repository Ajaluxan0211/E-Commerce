import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Heart,
  MapPin,
  User,
  Truck,
  KeyRound,
  ArrowRight,
  CheckCircle2,
  Circle,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { useStore } from '../../../shared/contexts/StoreContext';
import { fetchMyOrders, fetchSavedAddresses, resolveAssetUrl } from '../../../shared/api/api';
import { ORDER_STATUS_LABELS } from '../../components/OrderTrackingView';

export default function AccountDashboard() {
  const { user, wishlist } = useStore();
  const [orders, setOrders] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([fetchMyOrders().catch(() => []), fetchSavedAddresses().catch(() => [])])
      .then(([ordList, addrList]) => {
        if (!active) return;
        setOrders(Array.isArray(ordList) ? ordList : []);
        setAddresses(Array.isArray(addrList) ? addrList : []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const profileCompletion = useMemo(() => {
    const hasDefaultAddr =
      addresses.length > 0 || Boolean(user?.address?.trim() && user?.city?.trim());
    const steps = [
      { label: 'Full name added', done: Boolean(user?.name?.trim()) },
      { label: 'Verified email address', done: Boolean(user?.email?.trim()) },
      { label: 'Phone number configured', done: Boolean(user?.phone?.trim()) },
      { label: 'Profile photo uploaded', done: Boolean(user?.avatarUrl?.trim()) },
      { label: 'Saved shipping address', done: hasDefaultAddr },
    ];
    const doneCount = steps.filter((s) => s.done).length;
    const percent = Math.round((doneCount / steps.length) * 100);
    return { steps, doneCount, percent };
  }, [user, addresses]);

  const greeting = useMemo(() => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good morning';
    if (hr < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const recentOrders = orders.slice(0, 4);
  const activeDeliveries = orders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  ).length;

  return (
    <div className="space-y-6">
      {/* Personalized Welcome Banner */}
      <div className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 bg-gradient-to-br from-[#0b172d] via-[#091326] to-[#0c1d33] flex flex-wrap items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          {user?.avatarUrl ? (
            <img
              src={resolveAssetUrl(user.avatarUrl)}
              alt={user.name}
              className="w-16 h-16 rounded-2xl object-cover border-2 border-[#b4f02e]/60 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-[#b4f02e]/15 border border-[#b4f02e]/40 flex items-center justify-center text-[#b4f02e] shrink-0">
              <Sparkles className="w-7 h-7" />
            </div>
          )}
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-widest text-sky-400">
              Customer Account Overview
            </span>
            <h1 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-white">
              {greeting}, {user?.name}!
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              Manage your orders, saved addresses, wishlist favorites, and account security in one
              place.
            </p>
          </div>
        </div>

        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-xs sm:text-sm transition-colors"
        >
          <ShoppingBag className="w-4 h-4" /> Explore Store
        </Link>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Link
          to="/account/orders"
          className="glass-card rounded-2xl p-5 border border-white/10 hover:border-sky-400/40 transition-all space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Total Orders</span>
            <Package className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-bold text-white">{loading ? '—' : orders.length}</p>
          <p className="text-[11px] text-sky-300">
            {activeDeliveries > 0
              ? `${activeDeliveries} active shipment(s)`
              : 'View complete order history →'}
          </p>
        </Link>

        <Link
          to="/account/wishlist"
          className="glass-card rounded-2xl p-5 border border-white/10 hover:border-rose-400/40 transition-all space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Saved Wishlist</span>
            <Heart className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-white">{wishlist.length}</p>
          <p className="text-[11px] text-slate-400">Synchronized across devices →</p>
        </Link>

        <Link
          to="/account/addresses"
          className="glass-card rounded-2xl p-5 border border-white/10 hover:border-[#b4f02e]/40 transition-all space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Saved Addresses</span>
            <MapPin className="w-4 h-4 text-[#b4f02e]" />
          </div>
          <p className="text-2xl font-bold text-white">{loading ? '—' : addresses.length}</p>
          <p className="text-[11px] text-slate-400">Ready for 1-click checkout →</p>
        </Link>

        <Link
          to="/account/profile"
          className="glass-card rounded-2xl p-5 border border-white/10 hover:border-emerald-400/40 transition-all space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Profile Completion</span>
            <User className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-[#b4f02e]">{profileCompletion.percent}%</p>
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#b4f02e] transition-all duration-500"
              style={{ width: `${profileCompletion.percent}%` }}
            />
          </div>
        </Link>
      </div>

      {/* Middle Grid: Recent Orders + Profile Completion Checklist */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Recent Orders */}
        <div className="xl:col-span-8 glass-card rounded-3xl p-6 border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Package className="w-5 h-5 text-sky-400" /> Recent Orders
            </h2>
            <Link
              to="/account/orders"
              className="text-xs font-bold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <p className="text-sm text-slate-400 py-8 text-center">Loading recent orders...</p>
          ) : recentOrders.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#0b1528] border border-white/10 text-center space-y-3">
              <p className="text-sm text-slate-300">You haven&apos;t placed any orders yet.</p>
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold"
              >
                Start Shopping
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {recentOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-4 rounded-2xl bg-[#0b1528] border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-white">
                        {ord.orderNumber}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          ord.status === 'cancelled'
                            ? 'bg-rose-500/15 text-rose-300'
                            : ord.status === 'delivered'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-sky-500/15 text-sky-300'
                        }`}
                      >
                        {ORDER_STATUS_LABELS[ord.status] || ord.status}
                      </span>
                    </div>
                    <p className="text-slate-400">
                      {ord.createdAt} • {ord.items?.length || 0} item(s) • {ord.paymentMethod}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-[#b4f02e]">
                      ${Number(ord.total).toFixed(2)}
                    </span>
                    <Link
                      to={`/account/orders/${ord.orderNumber}`}
                      className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 font-bold text-white"
                    >
                      Details
                    </Link>
                    <Link
                      to={`/account/tracking?order=${ord.orderNumber}`}
                      className="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 font-bold text-sky-300"
                    >
                      Track
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Profile Completion & Quick Navigation */}
        <div className="xl:col-span-4 space-y-5">
          <div className="glass-card rounded-3xl p-6 border border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Profile Readiness</h2>
              <span className="text-xs font-bold text-[#b4f02e]">
                {profileCompletion.doneCount}/{profileCompletion.steps.length}
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              {profileCompletion.steps.map((step) => (
                <div key={step.label} className="flex items-center gap-2.5">
                  {step.done ? (
                    <CheckCircle2 className="w-4 h-4 text-[#b4f02e] shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-600 shrink-0" />
                  )}
                  <span className={step.done ? 'text-slate-200' : 'text-slate-500'}>
                    {step.label}
                  </span>
                </div>
              ))}
            </div>

            {profileCompletion.percent < 100 && (
              <Link
                to="/account/profile"
                className="block w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-center text-xs font-bold text-sky-300"
              >
                Complete My Profile →
              </Link>
            )}
          </div>

          {/* Quick Navigation */}
          <div className="glass-card rounded-3xl p-6 border border-white/10 space-y-3">
            <h2 className="text-base font-bold text-white">Quick Shortcuts</h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <Link
                to="/account/profile"
                className="p-3 rounded-xl bg-[#0b1528] hover:bg-white/5 border border-white/10 flex items-center gap-2 font-semibold text-slate-200"
              >
                <User className="w-4 h-4 text-sky-400 shrink-0" /> Edit Profile
              </Link>
              <Link
                to="/account/addresses"
                className="p-3 rounded-xl bg-[#0b1528] hover:bg-white/5 border border-white/10 flex items-center gap-2 font-semibold text-slate-200"
              >
                <MapPin className="w-4 h-4 text-[#b4f02e] shrink-0" /> Addresses
              </Link>
              <Link
                to="/account/tracking"
                className="p-3 rounded-xl bg-[#0b1528] hover:bg-white/5 border border-white/10 flex items-center gap-2 font-semibold text-slate-200"
              >
                <Truck className="w-4 h-4 text-sky-400 shrink-0" /> Track Order
              </Link>
              <Link
                to="/account/password"
                className="p-3 rounded-xl bg-[#0b1528] hover:bg-white/5 border border-white/10 flex items-center gap-2 font-semibold text-slate-200"
              >
                <KeyRound className="w-4 h-4 text-emerald-400 shrink-0" /> Security
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
