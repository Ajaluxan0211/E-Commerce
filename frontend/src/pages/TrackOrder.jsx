import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Package,
  ShieldCheck,
  Truck,
  CheckCircle2,
  Clock,
  XCircle,
  MapPin,
  CreditCard,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { fetchMyOrders, trackOrderByNumber, resolveAssetUrl } from '../services/api';

const PIPELINE_STEPS = [
  { key: 'pending_verification', label: 'Order Placed', icon: Clock },
  { key: 'verified', label: 'Verified', icon: ShieldCheck },
  { key: 'shipped', label: 'Packed & Shipped', icon: Package },
  { key: 'out_for_delivery', label: 'Out for Delivery', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: CheckCircle2 },
];

export default function TrackOrder() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useStore();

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
          setMyOrders(list || []);
          if (!initialCode && list?.length > 0) {
            setActiveOrder(list[0]);
            setLookupInput(list[0].orderNumber);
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
        .catch((err) => setErrorMsg(err.message))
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
    ? PIPELINE_STEPS.findIndex((s) => s.key === activeOrder.status)
    : -1;

  return (
    <div className="pt-28 pb-20 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
      <div className="space-y-2 text-center">
        <span className="text-xs font-semibold uppercase tracking-widest text-sky-400">
          Real-Time Logistics
        </span>
        <h1 className="font-serif-editorial text-3xl sm:text-5xl font-bold text-white">
          Track Your Order
        </h1>
        <p className="text-sm text-slate-400">
          Enter your order reference number below to check verification, courier tracking, and
          delivery progress.
        </p>
      </div>

      <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-6">
        <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Enter Order ID (e.g. AUX-842190)"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value.toUpperCase())}
              className="w-full bg-[#0e182c] border border-white/10 rounded-xl pl-11 pr-4 py-3 text-sm font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-7 py-3 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm cursor-pointer"
          >
            {loading ? 'Searching...' : 'Track Order'}
          </button>
        </form>

        {myOrders.length > 0 ? (
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="text-slate-400">Your Recent Orders:</span>
            {myOrders.map((mo) => (
              <button
                key={mo.id}
                onClick={() => {
                  setActiveOrder(mo);
                  setLookupInput(mo.orderNumber);
                  setSearchParams({ order: mo.orderNumber });
                }}
                className={`px-3 py-1 rounded-lg font-mono border cursor-pointer ${
                  activeOrder?.orderNumber === mo.orderNumber
                    ? 'bg-sky-500/20 text-sky-300 border-sky-400/40'
                    : 'bg-white/5 text-slate-300 border-white/10'
                }`}
              >
                {mo.orderNumber}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400">
            <span>Sample Order IDs:</span>
            {['AUX-842190', 'AUX-841905', 'AUX-839412'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setSearchParams({ order: sample })}
                className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 font-mono text-sky-300 border border-white/10 cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        {activeOrder && (
          <div className="p-6 rounded-2xl bg-[#0a1324] border border-white/10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
              <div>
                <span className="font-mono text-xl font-bold text-white">
                  {activeOrder.orderNumber}
                </span>
                <p className="text-xs text-slate-400 mt-0.5">
                  Estimated Delivery: {activeOrder.estimatedDelivery} • Destination:{' '}
                  {activeOrder.customer.city}
                </p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-white">${activeOrder.total.toFixed(2)}</p>
                <p className="text-xs text-emerald-300 inline-flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5" /> {activeOrder.paymentMethod} (
                  {activeOrder.paymentStatus})
                </p>
              </div>
            </div>

            {activeOrder.status === 'cancelled' ? (
              <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-400/30 flex items-center gap-3 text-rose-200 text-sm">
                <XCircle className="w-5 h-5 shrink-0" />
                <div>
                  <p className="font-bold">Order Cancelled</p>
                  <p className="text-xs opacity-80">{activeOrder.deliveryNotes}</p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-2 pt-2">
                {PIPELINE_STEPS.map((step, idx) => {
                  const Icon = step.icon;
                  const completed = idx <= currentStepIdx;
                  const current = idx === currentStepIdx;
                  return (
                    <div key={step.key} className="flex flex-col items-center text-center gap-2">
                      <div
                        className={`w-11 h-11 rounded-full flex items-center justify-center border-2 transition-all ${
                          current
                            ? 'bg-[#b4f02e] text-[#04101d] border-[#b4f02e] shadow-[0_0_20px_rgba(180,240,46,0.45)]'
                            : completed
                              ? 'bg-sky-500/25 text-sky-300 border-sky-400'
                              : 'bg-white/5 text-slate-500 border-white/10'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <span
                        className={`text-[11px] sm:text-xs font-semibold leading-tight ${
                          completed ? 'text-white' : 'text-slate-500'
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {activeOrder.trackingNumber && (
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                  <span className="text-slate-400 block">Courier Tracking Number</span>
                  <span className="font-mono font-bold text-sky-300 text-sm">
                    {activeOrder.trackingNumber}
                  </span>
                </div>
              )}
              {activeOrder.deliveryNotes && (
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-start gap-2 sm:col-span-2">
                  <MapPin className="w-4 h-4 text-[#b4f02e] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-slate-400 block">Latest Dispatch Note</span>
                    <span className="text-white font-medium">{activeOrder.deliveryNotes}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              {activeOrder.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 text-xs p-2.5 rounded-xl bg-black/20"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={resolveAssetUrl(item.image)}
                      alt={item.name}
                      className="w-10 h-10 rounded-lg object-cover"
                    />
                    <span className="font-semibold text-white">
                      {item.name} × {item.quantity}
                    </span>
                  </div>
                  <span className="text-slate-300 font-semibold">
                    ${(item.price * item.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
