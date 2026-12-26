import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  CreditCard,
  Search,
  History,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  adminFetchOrders,
  adminUpdateOrderStatus,
  resolveAssetUrl,
} from '../../shared/api/api';
import { getColorName } from '../../shared/utils/productHelpers';

const ORDER_STATUS_META = {
  pending_verification: {
    label: 'Pending Verification',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    next: { status: 'verified', label: 'Verify Order' },
  },
  verified: {
    label: 'Verified / Processing',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
    next: { status: 'shipped', label: 'Mark Shipped' },
  },
  shipped: {
    label: 'Shipped',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30',
    next: { status: 'out_for_delivery', label: 'Out for Delivery' },
  },
  out_for_delivery: {
    label: 'Out for Delivery',
    badge: 'bg-purple-500/15 text-purple-300 border-purple-400/30',
    next: { status: 'delivered', label: 'Confirm Delivered' },
  },
  delivered: {
    label: 'Delivered',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
    next: null,
  },
  cancelled: {
    label: 'Cancelled',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
    next: null,
  },
};

const PAGE_SIZE = 6;

export default function Orders() {
  const [searchParams] = useSearchParams();
  const { siteSettings, refreshProducts, notify } = useStore();
  const currency = siteSettings?.currency_symbol || '$';

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [payFilter, setPayFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [drafts, setDrafts] = useState({});
  const [expandedHistory, setExpandedHistory] = useState({});
  const [busyId, setBusyId] = useState(null);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelBusy, setCancelBusy] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const list = await adminFetchOrders({
        status: statusFilter,
        paymentStatus: payFilter,
        search: search.trim(),
        dateFrom,
        dateTo,
      });
      const safeList = Array.isArray(list) ? list : [];
      setOrders(safeList);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const o of safeList) {
          next[o.id] = {
            trackingNumber: o.trackingNumber || '',
            estimatedDelivery: o.estimatedDelivery || '3–5 Business Days',
            deliveryNotes: o.deliveryNotes || '',
            paymentVerificationRef: o.payment?.verificationRef || '',
          };
        }
        return next;
      });
    } catch (err) {
      notify(err.message || 'Could not load orders', 'info');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, payFilter, search, dateFrom, dateTo, notify]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadOrders();
    }, 200);
    return () => clearTimeout(t);
  }, [loadOrders]);

  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE));
  const safePage = Math.min(totalPages, page);
  const pagedOrders = orders.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const transitionStatus = async (order, nextStatus, customNote = null) => {
    setBusyId(order.id);
    try {
      const d = drafts[order.id] || {};
      let note = d.deliveryNotes;
      if (customNote !== null) {
        note = customNote;
      } else if (nextStatus === 'verified' && (!note || note.includes('awaiting'))) {
        note = 'Verified by Admin — preparing shipment';
      } else if (nextStatus === 'shipped') {
        note = 'Packed & handed to courier';
      } else if (nextStatus === 'out_for_delivery') {
        note = 'Courier out for local delivery';
      } else if (nextStatus === 'delivered') {
        note = 'Delivered to customer';
      }

      // Preserve existing paymentStatus — never auto-mark 'paid' without verified payment record!
      await adminUpdateOrderStatus(order.id, {
        status: nextStatus,
        paymentStatus: order.paymentStatus,
        trackingNumber: d.trackingNumber,
        estimatedDelivery: d.estimatedDelivery,
        deliveryNotes: note,
      });

      notify(`Order ${order.orderNumber} updated to ${ORDER_STATUS_META[nextStatus]?.label || nextStatus}`);
      await Promise.all([loadOrders(), refreshProducts()]);
    } catch (err) {
      notify(err.message || 'Order status update failed', 'info');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveLogistics = async (order) => {
    setBusyId(order.id);
    try {
      const d = drafts[order.id] || {};
      await adminUpdateOrderStatus(order.id, {
        status: order.status,
        paymentStatus: order.paymentStatus,
        trackingNumber: d.trackingNumber,
        estimatedDelivery: d.estimatedDelivery,
        deliveryNotes: d.deliveryNotes,
      });
      notify(`Saved tracking & dispatch notes for ${order.orderNumber}`);
      await loadOrders();
    } catch (err) {
      notify(err.message || 'Failed to save order details', 'info');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyPayment = async (order) => {
    const d = drafts[order.id] || {};
    const ref = String(d.paymentVerificationRef || '').trim();
    if (!ref) {
      notify('Enter a payment receipt, slip, or COD settlement reference before marking Paid.', 'info');
      return;
    }

    setBusyId(order.id);
    try {
      await adminUpdateOrderStatus(order.id, {
        status: order.status,
        paymentStatus: 'paid',
        paymentVerificationRef: ref,
        trackingNumber: d.trackingNumber,
        estimatedDelivery: d.estimatedDelivery,
        deliveryNotes: d.deliveryNotes,
      });
      notify(`Verified payment settlement for ${order.orderNumber}!`);
      await loadOrders();
    } catch (err) {
      notify(err.message || 'Payment verification failed', 'info');
    } finally {
      setBusyId(null);
    }
  };

  const executeCancelOrder = async () => {
    if (!cancelTarget) return;
    setCancelBusy(true);
    try {
      await adminUpdateOrderStatus(cancelTarget.id, {
        status: 'cancelled',
        deliveryNotes: 'Order cancelled by Admin — stock restored',
      });
      notify(`Order ${cancelTarget.orderNumber} cancelled and stock restored`, 'info');
      setCancelTarget(null);
      await Promise.all([loadOrders(), refreshProducts()]);
    } catch (err) {
      notify(err.message || 'Could not cancel order', 'info');
    } finally {
      setCancelBusy(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setPayFilter('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">
          Order Management ({orders.length})
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Inspect complete order breakdowns, enforce valid fulfillment transitions, verify payment
          settlements, and view status history.
        </p>
      </div>

      {/* Search & Multi-Filter Bar */}
      <div className="glass-card rounded-2xl p-4 sm:p-5 border border-white/10 space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Order ref, customer name, email, phone..."
              className="w-full bg-[#0b1322] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full bg-[#0b1322] border border-white/10 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
            >
              <option value="all">All Order Statuses</option>
              <option value="pending_verification">Pending Verification</option>
              <option value="verified">Verified / Processing</option>
              <option value="shipped">Shipped</option>
              <option value="out_for_delivery">Out for Delivery</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={payFilter}
              onChange={(e) => {
                setPayFilter(e.target.value);
                setPage(1);
              }}
              className="w-full bg-[#0b1322] border border-white/10 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
            >
              <option value="all">All Payment Statuses</option>
              <option value="pending">Payment Pending</option>
              <option value="paid">Payment Paid</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              title="From date"
              className="w-full bg-[#0b1322] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="lg:col-span-2 flex gap-2">
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              title="To date"
              className="w-full bg-[#0b1322] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            />
            {(search || statusFilter !== 'all' || payFilter !== 'all' || dateFrom || dateTo) && (
              <button
                type="button"
                onClick={resetFilters}
                title="Reset filters"
                className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="glass-card rounded-2xl p-12 text-center text-sm text-slate-400">
          Loading customer orders...
        </div>
      ) : pagedOrders.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center text-sm text-slate-400">
          No orders found matching the selected filters.
        </div>
      ) : (
        <div className="space-y-5">
          {pagedOrders.map((order) => {
            const meta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.pending_verification;
            const d = drafts[order.id] || {
              trackingNumber: '',
              estimatedDelivery: '3–5 Business Days',
              deliveryNotes: '',
              paymentVerificationRef: '',
            };
            const busy = busyId === order.id;
            const showHist = Boolean(expandedHistory[order.id]);
            const canCancel = order.status !== 'cancelled' && order.status !== 'delivered';

            return (
              <div
                key={order.id}
                className="glass-card rounded-2xl p-6 space-y-5 border border-white/10"
              >
                {/* Order Header */}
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
                      {order.stockRestored && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300">
                          Stock Restored
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      Placed: {order.createdAt} •{' '}
                      {order.deliveryMethod === 'express'
                        ? 'Express Priority'
                        : 'Standard Delivery'}{' '}
                      • {order.paymentMethod}
                      {order.payment?.transactionId ? ` (${order.payment.transactionId})` : ''}
                      {order.payment?.verificationRef
                        ? ` • Settlement Ref: ${order.payment.verificationRef}`
                        : ''}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-2xl font-bold text-white">
                      {currency}
                      {Number(order.total).toFixed(2)}
                    </p>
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

                {/* Customer, Items & Full Price Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-4 space-y-1.5 text-xs bg-[#0b1426] p-4 rounded-xl border border-white/[0.06]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400 mb-1.5">
                      Customer & Shipping Address
                    </p>
                    <p className="text-sm font-bold text-white">{order.customer?.fullName}</p>
                    <p className="text-slate-300">{order.customer?.email}</p>
                    {order.customer?.phone && (
                      <p className="text-slate-300">{order.customer.phone}</p>
                    )}
                    <p className="text-slate-300 pt-1">
                      {order.customer?.addressLine1 || order.customer?.address}
                    </p>
                    {order.customer?.addressLine2 && (
                      <p className="text-slate-300">{order.customer.addressLine2}</p>
                    )}
                    <p className="text-slate-200 font-medium">{order.customer?.city}</p>
                  </div>

                  <div className="lg:col-span-5 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Purchased Products ({order.items?.length || 0})
                    </p>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {(order.items || []).map((item) => {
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
                            className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#0b1426] border border-white/[0.06] text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={resolveAssetUrl(item.image)}
                                alt={item.name}
                                className="w-11 h-11 rounded-lg object-cover bg-slate-900 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-bold text-white truncate">{item.name}</p>
                                {vParts.length > 0 && (
                                  <p className="text-[11px] text-sky-300 truncate">
                                    {vParts.join(' • ')}
                                  </p>
                                )}
                                <p className="text-slate-400">
                                  Qty {item.quantity} × {currency}
                                  {Number(item.price).toFixed(2)}
                                </p>
                              </div>
                            </div>
                            <span className="font-bold text-white shrink-0">
                              {currency}
                              {(Number(item.price) * Number(item.quantity)).toFixed(2)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Authoritative Totals Card */}
                  <div className="lg:col-span-3 bg-[#0b1426] p-4 rounded-xl border border-white/[0.06] space-y-1.5 text-xs">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#b4f02e] mb-1.5">
                      Financial Summary
                    </p>
                    <div className="flex justify-between text-slate-400">
                      <span>Subtotal</span>
                      <span className="text-slate-200">
                        {currency}
                        {Number(order.subtotal).toFixed(2)}
                      </span>
                    </div>
                    {Number(order.productDiscount) > 0 && (
                      <div className="flex justify-between text-emerald-300">
                        <span>Catalog Discount</span>
                        <span>
                          -{currency}
                          {Number(order.productDiscount).toFixed(2)}
                        </span>
                      </div>
                    )}
                    {Number(order.discount) > 0 && (
                      <div className="flex justify-between text-[#b4f02e]">
                        <span>Coupon ({order.promoCode})</span>
                        <span>
                          -{currency}
                          {Number(order.discount).toFixed(2)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-400">
                      <span>Delivery</span>
                      <span className="text-slate-200">
                        {Number(order.shippingCost) === 0
                          ? 'FREE'
                          : `${currency}${Number(order.shippingCost).toFixed(2)}`}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Tax</span>
                      <span className="text-slate-200">
                        {currency}
                        {Number(order.taxAmount || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-white text-sm pt-1.5 border-t border-white/10">
                      <span>Total</span>
                      <span className="text-[#b4f02e]">
                        {currency}
                        {Number(order.total).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Tracking, Notes & Verified Payment Controls */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
                  <div className="lg:col-span-3">
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Courier Tracking Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. FDX-992817441"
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

                  <div className="lg:col-span-4 flex items-end gap-2">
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
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaveLogistics(order)}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white shrink-0 cursor-pointer"
                    >
                      Save Note
                    </button>
                  </div>

                  {/* Verified Payment Settlement Box */}
                  <div className="lg:col-span-5 flex items-end gap-2">
                    {order.paymentStatus === 'pending' && order.status !== 'cancelled' ? (
                      <>
                        <div className="flex-1">
                          <label className="block text-[11px] text-amber-300 font-semibold mb-1">
                            Payment Settlement Reference (Required to mark Paid)
                          </label>
                          <input
                            type="text"
                            placeholder="Bank slip / COD receipt ID..."
                            value={d.paymentVerificationRef}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [order.id]: { ...d, paymentVerificationRef: e.target.value },
                              }))
                            }
                            className="w-full bg-[#0b1426] border border-amber-400/30 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVerifyPayment(order)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-xs font-bold shrink-0 cursor-pointer"
                        >
                          Verify Paid
                        </button>
                      </>
                    ) : (
                      <div className="w-full p-2.5 rounded-xl bg-[#0b1426] border border-white/10 text-xs text-slate-400 flex items-center justify-between">
                        <span>Payment Record: {order.payment?.transactionId || 'N/A'}</span>
                        <span className="uppercase font-bold text-emerald-300">
                          {order.paymentStatus}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Valid Transitions Pipeline + History Toggle */}
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {meta.next ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => transitionStatus(order, meta.next.status)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] text-xs font-bold shadow-[0_0_16px_rgba(180,240,46,0.25)] cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Next Step: {meta.next.label}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400 font-medium">
                        Order is in terminal state ({meta.label})
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistory((prev) => ({
                          ...prev,
                          [order.id]: !prev[order.id],
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5 text-sky-400" />
                      Status History ({order.statusHistory?.length || 1})
                      {showHist ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {canCancel && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setCancelTarget(order)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-400/25 text-xs font-bold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel & Restore Stock
                    </button>
                  )}
                </div>

                {/* Authentic Status History Log */}
                {showHist && (
                  <div className="p-4 rounded-xl bg-[#070f1e] border border-white/10 space-y-2 text-xs">
                    <p className="font-bold text-slate-300 uppercase tracking-wider text-[11px]">
                      Recorded Status & Payment Audit Trail
                    </p>
                    {(order.statusHistory || []).map((h) => (
                      <div
                        key={h.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-b border-white/5 last:border-0"
                      >
                        <div>
                          <span className="font-bold text-sky-300 uppercase">
                            {h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}
                          </span>
                          {h.note && <span className="text-slate-300 ml-2">— {h.note}</span>}
                        </div>
                        <span className="text-slate-400 font-mono text-[11px]">
                          {h.actorName} • {h.createdAt}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-400 pt-2">
              <span>
                Page {safePage} of {totalPages} ({orders.length} orders)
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
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={`Cancel Order ${cancelTarget?.orderNumber}?`}
        description="Cancelling this order will immediately restore its purchased item quantities back to inventory once and mark any settled payment as refunded. This action cannot be undone."
        confirmLabel="Cancel Order & Restore Stock"
        busy={cancelBusy}
        onCancel={() => setCancelTarget(null)}
        onConfirm={executeCancelOrder}
      />
    </div>
  );
}
