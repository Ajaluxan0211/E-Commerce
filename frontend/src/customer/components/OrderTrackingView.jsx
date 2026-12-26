import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Package,
  Settings,
  Truck,
  CheckCircle2,
  Clock,
  XCircle,
  MapPin,
  CreditCard,
  ExternalLink,
  Calendar,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { fetchMyOrders, trackOrderByNumber, resolveAssetUrl } from '../../shared/api/api';
import { getColorName } from '../../shared/utils/productHelpers';

export const TRACKING_PIPELINE_STEPS = [
  { key: 'pending_verification', label: 'Order Placed', icon: Clock },
  { key: 'verified', label: 'Processing', icon: Settings },
  { key: 'shipped', label: 'Shipped', icon: Package },
  { key: 'out_for_delivery', label: 'Out for Delivery', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: CheckCircle2 },
];

export const ORDER_STATUS_LABELS = {
  pending_verification: 'Order Placed',
  verified: 'Processing',
  shipped: 'Shipped',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

function formatRealTimestamp(ts) {
  if (!ts) return null;
  const normalized = ts.includes('T') ? ts : `${ts.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function OrderTrackingView({ embedded = false }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAuthenticated } = useStore();

  const initialCode = searchParams.get('order') || '';
  const [lookupInput, setLookupInput] = useState(initialCode);
  const [activeOrder, setActiveOrder] = useState(null);
  const [myOrders, setMyOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (user) {
      fetchMyOrders()
        .then((list) => {
          const arr = Array.isArray(list) ? list : [];
          setMyOrders(arr);
          if (!initialCode && arr.length > 0) {
            setActiveOrder(arr[0]);
            setLookupInput(arr[0].orderNumber);
          }
        })
        .catch(() => {});
    }
  }, [user, initialCode]);

  useEffect(() => {
    if (initialCode) {
      setLookupInput(initialCode);
      setLoading(true);
      setErrorMsg('');
      trackOrderByNumber(initialCode)
        .then((ord) => setActiveOrder(ord))
        .catch((err) => {
          setActiveOrder(null);
          setErrorMsg(err.message || 'Order not found');
        })
        .finally(() => setLoading(false));
    }
  }, [initialCode]);

  const handleLookup = async (e) => {
    e.preventDefault();
    if (!lookupInput.trim()) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const ord = await trackOrderByNumber(lookupInput.trim());
      setActiveOrder(ord);
      setSearchParams({ order: ord.orderNumber });
    } catch (err) {
      setActiveOrder(null);
      setErrorMsg(err.message || 'Order not found');
    } finally {
      setLoading(false);
    }
  };

  const currentStepIdx = activeOrder
    ? TRACKING_PIPELINE_STEPS.findIndex((s) => s.key === activeOrder.status)
    : -1;

  const isOwnedByCurrentUser =
    isAuthenticated &&
    activeOrder &&
    (Boolean(activeOrder.isOwner) ||
      (activeOrder.userId && Number(activeOrder.userId) === Number(user?.id)) ||
      (!activeOrder.userId &&
        activeOrder.customer?.email &&
        String(activeOrder.customer.email).toLowerCase() ===
          String(user?.email || '').toLowerCase()));

  return (
    <div className="space-y-6">
      {!embedded ? (
        <div className="space-y-2 text-center">
          <span className="text-xs font-semibold uppercase tracking-widest text-sky-400">
            Real-Time Order Logistics
          </span>
          <h1 className="font-serif-editorial text-3xl sm:text-5xl font-bold text-white">
            Track Your Order
          </h1>
          <p className="text-sm text-slate-400 max-w-2xl mx-auto">
            Enter your order reference number below to inspect live backend order status, courier
            tracking, and delivery milestones.
          </p>
        </div>
      ) : (
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Track Orders</h1>
          <p className="text-sm text-slate-400 mt-1">
            Select any of your orders or search by reference ID to follow live fulfillment progress.
          </p>
        </div>
      )}

      <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-6 border border-white/10">
        <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Enter Order Reference (e.g. AUX-100001)"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value.toUpperCase())}
              className="w-full bg-[#0e182c] border border-white/10 rounded-xl pl-11 pr-4 py-3 text-sm font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-7 py-3 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm cursor-pointer shrink-0"
          >
            {loading ? 'Searching...' : 'Track Order'}
          </button>
        </form>

        {myOrders.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="text-slate-400 font-medium">Your Orders:</span>
            {myOrders.slice(0, 8).map((mo) => (
              <button
                key={mo.id}
                type="button"
                onClick={() => {
                  setActiveOrder(mo);
                  setLookupInput(mo.orderNumber);
                  setSearchParams({ order: mo.orderNumber });
                  setErrorMsg('');
                }}
                className={`px-3 py-1.5 rounded-lg font-mono border transition-colors cursor-pointer ${
                  activeOrder?.orderNumber === mo.orderNumber
                    ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
                    : 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/10'
                }`}
              >
                {mo.orderNumber}
              </button>
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        {!activeOrder && !errorMsg && !loading && (
          <div className="py-10 text-center text-sm text-slate-400">
            Enter an order reference above (for example from your order confirmation receipt) to
            view its live status.
          </div>
        )}

        {activeOrder && (
          <div className="p-5 sm:p-6 rounded-2xl bg-[#0a1324] border border-white/10 space-y-6">
            {/* Header Info */}
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/10">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-xl font-bold text-white">
                    {activeOrder.orderNumber}
                  </span>
                  <span
                    className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                      activeOrder.status === 'cancelled'
                        ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                        : activeOrder.status === 'delivered'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                          : 'bg-sky-500/15 text-sky-300 border-sky-400/30'
                    }`}
                  >
                    {ORDER_STATUS_LABELS[activeOrder.status] || activeOrder.status}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Placed: {formatRealTimestamp(activeOrder.createdAt) || activeOrder.createdAt} •
                  Destination: {activeOrder.customer?.city}
                </p>
                {activeOrder.estimatedDelivery && (
                  <p className="text-xs text-slate-400">
                    Delivery Tier:{' '}
                    <span className="text-slate-200 font-medium">
                      {activeOrder.estimatedDelivery}
                    </span>
                  </p>
                )}
              </div>

              <div className="text-left sm:text-right space-y-1">
                <p className="text-lg font-bold text-white">${Number(activeOrder.total).toFixed(2)}</p>
                <p className="text-xs text-emerald-300 inline-flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5" /> {activeOrder.paymentMethod} (
                  {activeOrder.paymentStatus})
                </p>
                {isOwnedByCurrentUser && (
                  <div>
                    <Link
                      to={`/account/orders/${activeOrder.orderNumber}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#b4f02e] hover:underline"
                    >
                      Full Order Details <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                )}
              </div>
            </div>

            {/* 5-Stage Actual Backend Status Pipeline */}
            {activeOrder.status === 'cancelled' ? (
              <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-400/30 flex items-center gap-3 text-rose-200 text-sm">
                <XCircle className="w-5 h-5 shrink-0" />
                <div>
                  <p className="font-bold">Order Cancelled</p>
                  {activeOrder.deliveryNotes && (
                    <p className="text-xs opacity-85 mt-0.5">{activeOrder.deliveryNotes}</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-2 pt-2">
                {TRACKING_PIPELINE_STEPS.map((step, idx) => {
                  const Icon = step.icon;
                  const completed = idx <= currentStepIdx;
                  const current = idx === currentStepIdx;
                  return (
                    <div key={step.key} className="flex flex-col items-center text-center gap-2">
                      <div
                        className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center border-2 transition-all ${
                          current
                            ? 'bg-[#b4f02e] text-[#04101d] border-[#b4f02e] shadow-[0_0_20px_rgba(180,240,46,0.45)]'
                            : completed
                              ? 'bg-sky-500/25 text-sky-300 border-sky-400'
                              : 'bg-white/5 text-slate-500 border-white/10'
                        }`}
                      >
                        <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <span
                        className={`text-[11px] sm:text-xs font-semibold leading-tight ${
                          current
                            ? 'text-[#b4f02e]'
                            : completed
                              ? 'text-white'
                              : 'text-slate-500'
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Authentic Recorded Backend Timestamps & Notes (Never Fabricated) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="text-slate-400 block">Recorded Timestamps</span>
                  <p className="text-slate-200">
                    Placed: <strong>{formatRealTimestamp(activeOrder.createdAt)}</strong>
                  </p>
                  {activeOrder.verifiedAt && (
                    <p className="text-slate-200">
                      Processed: <strong>{formatRealTimestamp(activeOrder.verifiedAt)}</strong>
                    </p>
                  )}
                  {activeOrder.deliveredAt && (
                    <p className="text-emerald-300">
                      Delivered: <strong>{formatRealTimestamp(activeOrder.deliveredAt)}</strong>
                    </p>
                  )}
                </div>
              </div>

              {activeOrder.trackingNumber ? (
                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                  <span className="text-slate-400 block">Courier Tracking Number</span>
                  <span className="font-mono font-bold text-sky-300 text-sm mt-1 block">
                    {activeOrder.trackingNumber}
                  </span>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                  <span className="text-slate-400 block">Courier Tracking Number</span>
                  <span className="text-slate-400 mt-1 block">
                    Assigned once package is dispatched
                  </span>
                </div>
              )}

              {activeOrder.deliveryNotes && (
                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-start gap-2.5 sm:col-span-2">
                  <MapPin className="w-4 h-4 text-[#b4f02e] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-slate-400 block">Status Note</span>
                    <span className="text-white font-medium">{activeOrder.deliveryNotes}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Order Items */}
            <div className="space-y-2 pt-3 border-t border-white/10">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Items in This Shipment ({activeOrder.items?.length || 0})
              </p>
              {(activeOrder.items || []).map((item) => {
                const v = item.selectedVariations || {};
                const vParts = [
                  item.selectedColor ? getColorName(item.selectedColor) : null,
                  v.size,
                  v.model,
                  v.storage,
                ].filter(Boolean);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 text-xs p-2.5 rounded-xl bg-black/25 border border-white/[0.05]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={resolveAssetUrl(item.image)}
                        alt={item.name}
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="font-semibold text-white block truncate">
                          {item.name} × {item.quantity}
                        </span>
                        {vParts.length > 0 && (
                          <span className="text-[11px] text-sky-300 block truncate">
                            {vParts.join(' • ')}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-slate-200 font-semibold shrink-0">
                      ${(Number(item.price) * Number(item.quantity)).toFixed(2)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
