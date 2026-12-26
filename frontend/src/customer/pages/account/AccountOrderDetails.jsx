import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Package,
  MapPin,
  Truck,
  CreditCard,
  Copy,
  Check,
  AlertCircle,
  XCircle,
} from 'lucide-react';
import { fetchMyOrderDetail, resolveAssetUrl } from '../../../shared/api/api';
import { getColorName, getProductUrl } from '../../../shared/utils/productHelpers';
import {
  ORDER_STATUS_LABELS,
  TRACKING_PIPELINE_STEPS,
} from '../../components/OrderTrackingView';

export default function AccountOrderDetails() {
  const { orderRef } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!orderRef) return;
    setLoading(true);
    setErrorMsg('');
    fetchMyOrderDetail(orderRef)
      .then((res) => setOrder(res))
      .catch((err) => setErrorMsg(err.message || 'Unable to load order details.'))
      .finally(() => setLoading(false));
  }, [orderRef]);

  const handleCopy = () => {
    if (!order?.orderNumber) return;
    navigator.clipboard?.writeText(order.orderNumber).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  if (loading) {
    return (
      <div className="glass-card rounded-3xl p-12 text-center text-sm text-slate-400 border border-white/10">
        Loading order details...
      </div>
    );
  }

  if (errorMsg || !order) {
    return (
      <div className="glass-card rounded-3xl p-8 sm:p-10 text-center space-y-4 border border-rose-400/30">
        <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
        <h1 className="text-xl font-bold text-white">Order Unavailable</h1>
        <p className="text-sm text-slate-300">{errorMsg || 'Order could not be found.'}</p>
        <Link
          to="/account/orders"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white"
        >
          <ArrowLeft className="w-4 h-4" /> Back to My Orders
        </Link>
      </div>
    );
  }

  const currentStepIdx = TRACKING_PIPELINE_STEPS.findIndex((s) => s.key === order.status);
  const deliveryTierLabel =
    order.deliveryMethod === 'express'
      ? 'Express Priority Delivery (1–2 Business Days)'
      : 'Standard Delivery (3–5 Business Days)';

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/account/orders"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-sky-400 hover:text-sky-300"
        >
          <ArrowLeft className="w-4 h-4" /> Back to My Orders
        </Link>

        <Link
          to={`/account/tracking?order=${order.orderNumber}`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold"
        >
          <Truck className="w-3.5 h-3.5" /> Open Live Tracker
        </Link>
      </div>

      {/* Main Order Card */}
      <div className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 space-y-7">
        {/* Header Metadata */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-white/10">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-2xl sm:text-3xl font-bold text-white">
                {order.orderNumber}
              </h1>
              <button
                type="button"
                onClick={handleCopy}
                title="Copy Order Reference"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sky-300 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-[#b4f02e]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <span
                className={`text-xs font-bold uppercase px-3 py-1 rounded-full border ${
                  order.status === 'cancelled'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                    : order.status === 'delivered'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                      : 'bg-sky-500/15 text-sky-300 border-sky-400/30'
                }`}
              >
                {ORDER_STATUS_LABELS[order.status] || order.status}
              </span>
            </div>
            <p className="text-xs text-slate-400">Placed on {order.createdAt}</p>
          </div>

          <div className="text-left sm:text-right">
            <span className="text-xs text-slate-400 block">Final Total</span>
            <span className="text-2xl font-bold text-[#b4f02e]">
              ${Number(order.total).toFixed(2)}
            </span>
          </div>
        </div>

        {/* Status Pipeline */}
        {order.status === 'cancelled' ? (
          <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-400/30 flex items-center gap-3 text-rose-200 text-sm">
            <XCircle className="w-5 h-5 shrink-0" />
            <div>
              <p className="font-bold">This order was cancelled</p>
              {order.deliveryNotes && <p className="text-xs mt-0.5">{order.deliveryNotes}</p>}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-2">
            {TRACKING_PIPELINE_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const completed = idx <= currentStepIdx;
              const current = idx === currentStepIdx;
              return (
                <div key={step.key} className="flex flex-col items-center text-center gap-2">
                  <div
                    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border-2 ${
                      current
                        ? 'bg-[#b4f02e] text-[#04101d] border-[#b4f02e] shadow-[0_0_18px_rgba(180,240,46,0.4)]'
                        : completed
                          ? 'bg-sky-500/25 text-sky-300 border-sky-400'
                          : 'bg-white/5 text-slate-500 border-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[11px] sm:text-xs font-semibold ${
                      current ? 'text-[#b4f02e]' : completed ? 'text-white' : 'text-slate-500'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Purchased Products */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Package className="w-4 h-4 text-sky-400" /> Purchased Products (
            {order.items?.length || 0})
          </h2>

          <div className="space-y-2.5">
            {(order.items || []).map((item) => {
              const v = item.selectedVariations || {};
              const chips = [];
              if (item.selectedColor) {
                chips.push({
                  label: 'Color',
                  value: getColorName(item.selectedColor),
                  hex: item.selectedColor,
                });
              }
              if (v.size) chips.push({ label: 'Size', value: v.size });
              if (v.model) chips.push({ label: 'Model', value: v.model });
              if (v.storage) chips.push({ label: 'Storage', value: v.storage });

              const lineSubtotal =
                item.subtotal !== undefined
                  ? Number(item.subtotal)
                  : Number(item.price) * Number(item.quantity);

              return (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-[#0b1528] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 text-xs"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={resolveAssetUrl(item.image)}
                      alt={item.name}
                      className="w-16 h-16 rounded-xl object-cover bg-slate-900 border border-white/10 shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      {item.productId ? (
                        <Link
                          to={getProductUrl({ id: item.productId, name: item.name })}
                          className="text-sm font-bold text-white hover:text-sky-300 block truncate"
                        >
                          {item.name}
                        </Link>
                      ) : (
                        <p className="text-sm font-bold text-white truncate">{item.name}</p>
                      )}

                      {chips.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {chips.map((c) => (
                            <span
                              key={`${c.label}-${c.value}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[11px] text-slate-300"
                            >
                              {c.hex && (
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-white/40"
                                  style={{ backgroundColor: c.hex }}
                                />
                              )}
                              {c.label}: <strong className="text-white">{c.value}</strong>
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="text-slate-400">
                        Unit Price: ${Number(item.price).toFixed(2)} × Qty {item.quantity}
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <span className="text-[11px] text-slate-400 block">Item Subtotal</span>
                    <span className="text-sm font-bold text-white">
                      ${lineSubtotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Shipping, Delivery & Payment Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-5 rounded-2xl bg-[#0b1528] border border-white/10 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5 mb-2">
              <MapPin className="w-3.5 h-3.5" /> Shipping Address
            </p>
            <p className="text-sm font-bold text-white">{order.customer?.fullName}</p>
            <p className="text-slate-300">
              {order.customer?.addressLine1 || order.customer?.address}
            </p>
            {order.customer?.addressLine2 && (
              <p className="text-slate-300">{order.customer.addressLine2}</p>
            )}
            <p className="text-slate-300">
              {[
                order.customer?.cityName || order.customer?.city,
                order.customer?.district,
                order.customer?.postalCode,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
            {order.customer?.country && (
              <p className="text-slate-200 font-semibold">{order.customer.country}</p>
            )}
            <p className="text-slate-400 pt-1">{order.customer?.phone}</p>
          </div>

          <div className="p-5 rounded-2xl bg-[#0b1528] border border-white/10 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#b4f02e] flex items-center gap-1.5 mb-2">
              <Truck className="w-3.5 h-3.5" /> Delivery Information
            </p>
            <p className="text-white font-semibold">{deliveryTierLabel}</p>
            {order.estimatedDelivery && (
              <p className="text-slate-300">Window: {order.estimatedDelivery}</p>
            )}
            {order.trackingNumber && (
              <p className="text-slate-300">
                Tracking: <span className="font-mono text-sky-300">{order.trackingNumber}</span>
              </p>
            )}
            {order.deliveryNotes && (
              <p className="text-slate-400 pt-1">{order.deliveryNotes}</p>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-[#0b1528] border border-white/10 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5 mb-2">
              <CreditCard className="w-3.5 h-3.5" /> Payment Information
            </p>
            <p className="text-white font-semibold">{order.paymentMethod}</p>
            <p className="text-slate-300">
              Status:{' '}
              <span className="uppercase font-bold text-amber-300">{order.paymentStatus}</span>
            </p>
            {order.payment?.transactionId && (
              <p className="text-slate-300">
                Ref: <span className="font-mono text-sky-300">{order.payment.transactionId}</span>
              </p>
            )}
          </div>
        </div>

        {/* Authoritative Price Breakdown */}
        <div className="p-5 rounded-2xl bg-[#0b1528] border border-white/10 space-y-2 text-sm">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 pb-1">
            Price Breakdown
          </h3>
          {Number(order.originalSubtotal) > Number(order.subtotal) && (
            <div className="flex justify-between text-slate-400">
              <span>Original Subtotal</span>
              <span>${Number(order.originalSubtotal).toFixed(2)}</span>
            </div>
          )}
          {Number(order.productDiscount) > 0 && (
            <div className="flex justify-between text-emerald-300">
              <span>Product Discounts</span>
              <span>-${Number(order.productDiscount).toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-300">
            <span>Items Subtotal</span>
            <span>${Number(order.subtotal).toFixed(2)}</span>
          </div>
          {Number(order.discount) > 0 && (
            <div className="flex justify-between text-[#b4f02e]">
              <span>Coupon Discount{order.promoCode ? ` (${order.promoCode})` : ''}</span>
              <span>-${Number(order.discount).toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-300">
            <span>Delivery Charges</span>
            <span className={Number(order.shippingCost) === 0 ? 'text-[#b4f02e] font-bold' : ''}>
              {Number(order.shippingCost) === 0
                ? 'FREE'
                : `$${Number(order.shippingCost).toFixed(2)}`}
            </span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Tax</span>
            <span>${Number(order.taxAmount || 0).toFixed(2)}</span>
          </div>
          <div className="flex justify-between items-baseline text-xl font-bold text-white pt-3 border-t border-white/10">
            <span>Total</span>
            <span className="text-[#b4f02e]">${Number(order.total).toFixed(2)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
