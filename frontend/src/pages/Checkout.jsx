import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CreditCard,
  Wallet,
  Banknote,
  Lock,
  CheckCircle2,
  Truck,
  ArrowLeft,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { submitOrder, resolveAssetUrl } from '../services/api';

const PAYMENT_METHODS = [
  { id: 'Credit / Debit Card', label: 'Credit / Debit Card', icon: CreditCard },
  { id: 'Digital Wallet', label: 'PayPal / Apple Pay', icon: Wallet },
  { id: 'Cash on Delivery', label: 'Cash on Delivery', icon: Banknote },
];

export default function Checkout() {
  const navigate = useNavigate();
  const {
    cart,
    cartSubtotal,
    appliedPromo,
    freeShippingThreshold,
    clearCart,
    refreshProducts,
    user,
    notify,
  } = useStore();

  const [shipping, setShipping] = useState({
    fullName: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    address: user?.address || '',
    city: user?.city || '',
  });

  const [paymentMethod, setPaymentMethod] = useState('Credit / Debit Card');
  const [cardNumber, setCardNumber] = useState('4532 8910 4412 4242');
  const [cardExpiry, setCardExpiry] = useState('09/29');
  const [cardCvc, setCardCvc] = useState('842');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  const discountAmount = appliedPromo ? cartSubtotal * appliedPromo.discountRate : 0;
  const shippingCost = cartSubtotal >= freeShippingThreshold || cartSubtotal === 0 ? 0 : 12;
  const finalTotal = Math.max(0, cartSubtotal - discountAmount + shippingCost);

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const cleanDigits = cardNumber.replace(/\s+/g, '');
      const formattedItems = cart.map((item) => {
        const v = item.selectedVariations || {};
        const suffix = [v.size, v.model, v.storage].filter(Boolean).join(' / ');
        return {
          ...item,
          name: suffix ? `${item.name} (${suffix})` : item.name,
        };
      });
      const res = await submitOrder({
        items: formattedItems,
        promoCode: appliedPromo?.code || null,
        customer: shipping,
        payment: {
          method: paymentMethod,
          cardLast4: paymentMethod === 'Credit / Debit Card' ? cleanDigits.slice(-4) : '',
        },
      });
      setConfirmedOrder(res);
      clearCart();
      await refreshProducts();
      notify(`Order ${res.orderNumber} placed successfully!`);
    } catch (err) {
      notify(err.message || 'Checkout failed', 'info');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="pt-32 pb-20 max-w-2xl mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-card rounded-3xl p-8 sm:p-10 text-center space-y-6 border border-emerald-400/25"
        >
          <CheckCircle2 className="w-16 h-16 text-[#b4f02e] mx-auto" />
          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
              Payment & Order Recorded
            </span>
            <h1 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-white">
              Thank You for Your Order!
            </h1>
            <p className="text-sm text-slate-300">
              Order <strong className="font-mono text-sky-400">{confirmedOrder.orderNumber}</strong>{' '}
              has been placed and sent for verification & dispatch.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#0b1528] border border-white/10 text-left grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-slate-400">Order Reference</p>
              <p className="font-mono font-bold text-white mt-0.5">{confirmedOrder.orderNumber}</p>
            </div>
            <div>
              <p className="text-slate-400">Transaction ID</p>
              <p className="font-mono font-bold text-sky-300 mt-0.5">
                {confirmedOrder.payment?.transactionId || 'TXN-VERIFIED'}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Payment Method</p>
              <p className="font-semibold text-white mt-0.5">{confirmedOrder.paymentMethod}</p>
            </div>
            <div>
              <p className="text-slate-400">Amount ({confirmedOrder.paymentStatus})</p>
              <p className="font-bold text-[#b4f02e] mt-0.5">${confirmedOrder.total.toFixed(2)}</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={() => navigate(`/track-order?order=${confirmedOrder.orderNumber}`)}
              className="flex-1 py-3.5 px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Truck className="w-4 h-4" /> Track Live Order Status
            </button>
            <Link
              to="/shop"
              className="flex-1 py-3.5 px-5 rounded-xl bg-[#b4f02e] text-[#04101d] font-bold text-sm inline-flex items-center justify-center"
            >
              Continue Shopping
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="pt-32 pb-20 max-w-xl mx-auto px-4 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">No Items to Checkout</h1>
        <p className="text-sm text-slate-400">Add products to your cart before checking out.</p>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#b4f02e] text-[#04101d] font-bold text-sm"
        >
          Return to Shop
        </Link>
      </div>
    );
  }

  return (
    <div className="pt-28 pb-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-white">
            Secure Checkout & Payment
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Complete your shipping address and select a payment method.
          </p>
        </div>
        <Link
          to="/cart"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-sky-400 hover:text-sky-300"
        >
          <ArrowLeft className="w-4 h-4" /> Edit Cart
        </Link>
      </div>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Shipping + Payment */}
        <div className="lg:col-span-7 space-y-6">
          <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-4">
            <h2 className="text-lg font-bold text-white">1. Delivery Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={shipping.fullName}
                  onChange={(e) => setShipping({ ...shipping, fullName: e.target.value })}
                  placeholder="Elena Vance"
                  className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={shipping.email}
                  onChange={(e) => setShipping({ ...shipping, email: e.target.value })}
                  placeholder="elena@example.com"
                  className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={shipping.phone}
                  onChange={(e) => setShipping({ ...shipping, phone: e.target.value })}
                  placeholder="+1 (555) 234-8910"
                  className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  City & Postal Code *
                </label>
                <input
                  type="text"
                  required
                  value={shipping.city}
                  onChange={(e) => setShipping({ ...shipping, city: e.target.value })}
                  placeholder="San Francisco, CA 94107"
                  className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                Street Address *
              </label>
              <input
                type="text"
                required
                value={shipping.address}
                onChange={(e) => setShipping({ ...shipping, address: e.target.value })}
                placeholder="742 Evergreen Audio Blvd, Suite 4B"
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <h2 className="text-lg font-bold text-white">2. Payment Method</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {PAYMENT_METHODS.map((pm) => {
                const Icon = pm.icon;
                const selected = paymentMethod === pm.id;
                return (
                  <button
                    type="button"
                    key={pm.id}
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#b4f02e] bg-[#b4f02e]/10 text-white'
                        : 'border-white/10 bg-[#0c1629] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 mb-2 ${selected ? 'text-[#b4f02e]' : 'text-sky-400'}`}
                    />
                    <p className="text-xs font-bold">{pm.label}</p>
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'Credit / Debit Card' && (
              <div className="space-y-3 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Card Number
                  </label>
                  <input
                    type="text"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-4 py-3 text-sm font-mono text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Expiration (MM/YY)
                    </label>
                    <input
                      type="text"
                      required
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-4 py-3 text-sm font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">CVC</label>
                    <input
                      type="text"
                      required
                      value={cardCvc}
                      onChange={(e) => setCardCvc(e.target.value)}
                      className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-4 py-3 text-sm font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {paymentMethod === 'Digital Wallet' && (
              <p className="text-xs text-slate-300 bg-[#0c1629] p-4 rounded-xl border border-white/10">
                Instant Express Wallet authorization will complete immediately upon clicking Pay &
                Place Order.
              </p>
            )}

            {paymentMethod === 'Cash on Delivery' && (
              <p className="text-xs text-slate-300 bg-[#0c1629] p-4 rounded-xl border border-white/10">
                Pay in cash or mobile tap upon doorstep courier delivery. Payment status will be
                marked pending until delivery confirmation.
              </p>
            )}
          </div>
        </div>

        {/* Right: Summary */}
        <div className="lg:col-span-5 glass-card rounded-3xl p-6 sm:p-8 space-y-5 lg:sticky lg:top-24">
          <h2 className="text-lg font-bold text-white">Order Review ({cart.length} items)</h2>

          <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div
                key={item.variantKey || `${item.id}-${item.selectedColor}`}
                className="flex items-center justify-between gap-3 text-xs p-2.5 rounded-xl bg-[#0b1528]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={resolveAssetUrl(item.image)}
                    alt={item.name}
                    className="w-11 h-11 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">{item.name}</p>
                    <p className="text-slate-400">Qty {item.quantity}</p>
                  </div>
                </div>
                <span className="font-bold text-white shrink-0">
                  ${(item.price * item.quantity).toFixed(2)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2 text-sm pt-3 border-t border-white/10">
            <div className="flex justify-between text-slate-400">
              <span>Subtotal</span>
              <span className="text-white">${cartSubtotal.toFixed(2)}</span>
            </div>
            {appliedPromo && (
              <div className="flex justify-between text-[#b4f02e]">
                <span>Promo ({appliedPromo.code})</span>
                <span>-${discountAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-400">
              <span>Shipping</span>
              <span className="text-white">
                {shippingCost === 0 ? 'FREE' : `$${shippingCost.toFixed(2)}`}
              </span>
            </div>
            <div className="flex justify-between text-xl font-bold text-white pt-3 border-t border-white/10">
              <span>Total Payable</span>
              <span>${finalTotal.toFixed(2)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(180,240,46,0.28)] disabled:opacity-60 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            {submitting
              ? 'Processing Payment...'
              : paymentMethod === 'Cash on Delivery'
                ? `Place COD Order ($${finalTotal.toFixed(2)})`
                : `Pay $${finalTotal.toFixed(2)} & Place Order`}
          </button>
        </div>
      </form>
    </div>
  );
}
