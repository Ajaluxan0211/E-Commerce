import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  CreditCard,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  adminFetchOrders,
  adminUpdateOrderStatus,
  resolveAssetUrl,
} from '../../services/api';

const ORDER_STATUS_META = {
  pending_verification: {
    label: 'Pending Verification',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  },
  verified: {
    label: 'Verified',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  },
  shipped: {
    label: 'Packed & Shipped',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30',
  },
  out_for_delivery: {
    label: 'Out for Delivery',
    badge: 'bg-purple-500/15 text-purple-300 border-purple-400/30',
  },
  delivered: {
    label: 'Delivered',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  },
  cancelled: {
    label: 'Cancelled',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
  },
};

export default function Orders() {
  const { refreshProducts, notify } = useStore();
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('all');
  const [drafts, setDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);

  const loadOrders = useCallback(async () => {
    try {
      const list = await adminFetchOrders('all');
      setOrders(list);
      const nextDrafts = {};
      for (const o of list) {
        nextDrafts[o.id] = {
          trackingNumber: o.trackingNumber || '',
          estimatedDelivery: o.estimatedDelivery || '3–5 Business Days',
          deliveryNotes: o.deliveryNotes || '',
          paymentStatus: o.paymentStatus || 'paid',
        };
      }
      setDrafts(nextDrafts);
    } catch (err) {
      notify(err.message || 'Could not load orders', 'info');
    }
  }, [notify]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const filtered = useMemo(() => {
    if (filter === 'all') return orders;
    return orders.filter((o) => o.status === filter);
  }, [orders, filter]);

  const updateOrder = async (order, nextStatus, customNote = null) => {
    setBusyId(order.id);
    try {
      const d = drafts[order.id] || {};
      let note = d.deliveryNotes;
      if (customNote !== null) {
        note = customNote;
      } else if (nextStatus === 'verified' && (!note || note.includes('awaiting'))) {
        note = 'Verified by Admin — preparing shipment';
      } else if (nextStatus === 'shipped') {
        note = 'Packed & handed to express courier';
      } else if (nextStatus === 'out_for_delivery') {
        note = 'Courier out for local delivery';
      } else if (nextStatus === 'delivered') {
        note = 'Delivered to customer';
      }

      const nextPayStatus =
        nextStatus === 'delivered' && d.paymentStatus === 'pending' ? 'paid' : d.paymentStatus;

      await adminUpdateOrderStatus(order.id, {
        status: nextStatus,
        paymentStatus: nextPayStatus,
        trackingNumber: d.trackingNumber,
        estimatedDelivery: d.estimatedDelivery,
        deliveryNotes: note,
      });

      notify(`Order ${order.orderNumber} updated!`);
      await Promise.all([loadOrders(), refreshProducts()]);
    } catch (err) {
      notify(err.message || 'Order update failed', 'info');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">
          Orders, Payments & Delivery ({orders.length})
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Verify incoming orders, manage payment settlement status, and update courier tracking.
        </p>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: `All (${orders.length})` },
          {
            id: 'pending_verification',
            label: `Pending Verification (${orders.filter((o) => o.status === 'pending_verification').length})`,
          },
          {
            id: 'verified',
            label: `Verified (${orders.filter((o) => o.status === 'verified').length})`,
          },
          {
            id: 'shipped',
            label: `Shipped (${orders.filter((o) => o.status === 'shipped').length})`,
          },
          {
            id: 'out_for_delivery',
            label: `Out for Delivery (${orders.filter((o) => o.status === 'out_for_delivery').length})`,
          },
          {
            id: 'delivered',
            label: `Delivered (${orders.filter((o) => o.status === 'delivered').length})`,
          },
          {
            id: 'cancelled',
            label: `Cancelled (${orders.filter((o) => o.status === 'cancelled').length})`,
          },
        ].map((pill) => (
          <button
            key={pill.id}
            onClick={() => setFilter(pill.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              filter === pill.id
                ? 'bg-sky-500 text-white border-sky-400'
                : 'bg-[#0b1322] text-slate-300 border-white/10 hover:text-white'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center text-slate-400">
          No orders matching this status.
        </div>
      ) : (
        <div className="space-y-5">
          {filtered.map((order) => {
            const meta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.pending_verification;
            const d = drafts[order.id] || {
              trackingNumber: '',
              estimatedDelivery: '3–5 Business Days',
              deliveryNotes: '',
              paymentStatus: 'paid',
            };
            const busy = busyId === order.id;

            return (
              <div
                key={order.id}
                className="glass-card rounded-2xl p-6 space-y-5 border border-white/10"
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/10">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-lg font-bold text-white">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full border ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                      {order.isVerified ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#b4f02e]">
                          <ShieldCheck className="w-3.5 h-3.5" /> Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300">
                          <Clock className="w-3.5 h-3.5" /> Unverified
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      Placed: {order.createdAt} • {order.paymentMethod}
                      {order.payment?.transactionId ? ` (${order.payment.transactionId})` : ''}
                      {order.promoCode ? ` • Promo: ${order.promoCode}` : ''}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-2xl font-bold text-white">${order.total.toFixed(2)}</p>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                        order.paymentStatus === 'paid'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : order.paymentStatus === 'refunded'
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      <CreditCard className="w-3 h-3" /> {order.paymentStatus}
                    </span>
                  </div>
                </div>

                {/* Customer + Items */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-4 space-y-1.5 text-xs bg-[#0b1426] p-4 rounded-xl border border-white/[0.06]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400 mb-2">
                      Customer & Destination
                    </p>
                    <p className="text-sm font-bold text-white">{order.customer.fullName}</p>
                    <p className="text-slate-300">{order.customer.email}</p>
                    {order.customer.phone && <p className="text-slate-300">{order.customer.phone}</p>}
                    <p className="text-slate-400 pt-1">{order.customer.address}</p>
                    <p className="text-slate-200 font-medium">{order.customer.city}</p>
                  </div>

                  <div className="lg:col-span-8 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Line Items ({order.items.length})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-3 p-2.5 rounded-xl bg-[#0b1426] border border-white/[0.06]"
                        >
                          <img
                            src={resolveAssetUrl(item.image)}
                            alt={item.name}
                            className="w-12 h-12 rounded-lg object-cover bg-slate-900 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-white truncate">{item.name}</p>
                            <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-white/40"
                                style={{ backgroundColor: item.selectedColor }}
                              />
                              <span>
                                Qty {item.quantity} × ${item.price.toFixed(2)}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Payment Status + Tracking + Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2">
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] text-slate-400 mb-1">Payment Status</label>
                    <select
                      value={d.paymentStatus}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [order.id]: { ...d, paymentStatus: e.target.value },
                        }))
                      }
                      className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
                    >
                      <option value="paid">Paid</option>
                      <option value="pending">Pending</option>
                      <option value="refunded">Refunded</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Tracking Number
                    </label>
                    <input
                      type="text"
                      placeholder="FDX-992817441US"
                      value={d.trackingNumber}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [order.id]: { ...d, trackingNumber: e.target.value },
                        }))
                      }
                      className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="sm:col-span-6 flex items-end gap-2">
                    <div className="flex-1">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Dispatch / Delivery Note
                      </label>
                      <input
                        type="text"
                        value={d.deliveryNotes}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [order.id]: { ...d, deliveryNotes: e.target.value },
                          }))
                        }
                        className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <button
                      disabled={busy}
                      onClick={() => updateOrder(order, order.status, d.deliveryNotes)}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white shrink-0 cursor-pointer"
                    >
                      Save Details
                    </button>
                  </div>
                </div>

                {/* Action Pipeline */}
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      disabled={busy || order.status === 'verified'}
                      onClick={() => updateOrder(order, 'verified')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        order.status === 'pending_verification'
                          ? 'bg-[#b4f02e] text-[#04101d] shadow-[0_0_16px_rgba(180,240,46,0.3)]'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10 disabled:opacity-40'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> 1. Verify Order
                    </button>
                    <button
                      disabled={busy || order.status === 'shipped'}
                      onClick={() => updateOrder(order, 'shipped')}
                      className="px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 text-xs font-bold disabled:opacity-40 cursor-pointer"
                    >
                      2. Mark Shipped
                    </button>
                    <button
                      disabled={busy || order.status === 'out_for_delivery'}
                      onClick={() => updateOrder(order, 'out_for_delivery')}
                      className="px-3.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-400/30 text-xs font-bold disabled:opacity-40 cursor-pointer"
                    >
                      3. Out for Delivery
                    </button>
                    <button
                      disabled={busy || order.status === 'delivered'}
                      onClick={() => updateOrder(order, 'delivered')}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/30 text-xs font-bold disabled:opacity-40 cursor-pointer"
                    >
                      4. Confirm Delivered
                    </button>
                  </div>

                  {order.status !== 'cancelled' && order.status !== 'delivered' && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        updateOrder(
                          order,
                          'cancelled',
                          'Order cancelled by Admin — stock restored & payment refunded'
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-400/25 text-xs font-semibold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel & Restore Stock
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
