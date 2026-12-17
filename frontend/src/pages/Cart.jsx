import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  Tag,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { validatePromoCode, resolveAssetUrl } from '../services/api';
import { getColorName, getProductUrl } from '../utils/productHelpers';

export default function Cart() {
  const navigate = useNavigate();
  const {
    cart,
    updateCartQty,
    removeFromCart,
    clearCart,
    cartSubtotal,
    appliedPromo,
    setAppliedPromo,
    freeShippingThreshold,
    notify,
  } = useStore();

  const [promoInput, setPromoInput] = useState(appliedPromo?.code || '');
  const [applying, setApplying] = useState(false);

  const handleApplyPromo = async (e) => {
    e.preventDefault();
    if (!promoInput.trim()) return;
    setApplying(true);
    try {
      const res = await validatePromoCode(promoInput.trim(), cartSubtotal);
      setAppliedPromo(res);
      notify(`Promo ${res.code} applied (${res.discountPercent}% OFF)!`);
    } catch (err) {
      setAppliedPromo(null);
      notify(err.message || 'Invalid promo code', 'info');
    } finally {
      setApplying(false);
    }
  };

  const discountAmount = appliedPromo ? cartSubtotal * appliedPromo.discountRate : 0;
  const shippingCost = cartSubtotal >= freeShippingThreshold || cartSubtotal === 0 ? 0 : 12;
  const finalTotal = Math.max(0, cartSubtotal - discountAmount + shippingCost);

  return (
    <div className="pt-28 pb-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-white">
            Shopping Cart
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Review your items and apply discount coupons before checkout.
          </p>
        </div>

        <Link
          to="/shop"
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-sky-400 hover:text-sky-300"
        >
          <ArrowLeft className="w-4 h-4" /> Continue Shopping
        </Link>
      </div>

      {cart.length === 0 ? (
        <div className="glass-card rounded-3xl p-14 text-center space-y-5">
          <ShoppingBag className="w-14 h-14 text-slate-500 mx-auto" />
          <h2 className="text-xl font-bold text-white">Your cart is currently empty</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Browse our flagship wireless headphones, mirrorless cameras, and lifestyle gear to start
            building your order.
          </p>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#b4f02e] text-[#04101d] font-bold text-sm"
          >
            Browse Products <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Items List */}
          <div className="lg:col-span-8 space-y-4">
            {cartSubtotal < freeShippingThreshold && (
              <div className="p-4 rounded-2xl bg-sky-500/10 border border-sky-400/25 text-xs sm:text-sm text-sky-200 flex items-center justify-between gap-4">
                <span>
                  Add <strong>${(freeShippingThreshold - cartSubtotal).toFixed(2)}</strong> more to
                  unlock <strong>FREE Express Courier Delivery</strong>!
                </span>
                <Link to="/shop" className="font-bold text-[#b4f02e] shrink-0">
                  + Add Items
                </Link>
              </div>
            )}

            <AnimatePresence>
              {cart.map((item) => {
                const itemKey = item.variantKey || `${item.id}-${item.selectedColor}`;
                const v = item.selectedVariations || {};
                const variantTags = [
                  v.size ? `Size: ${v.size}` : null,
                  v.model ? `Model: ${v.model}` : null,
                  v.storage ? `Storage: ${v.storage}` : null,
                ].filter(Boolean);

                return (
                <motion.div
                  layout
                  key={itemKey}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -30 }}
                  className="glass-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4"
                >
                  <Link to={getProductUrl(item)} className="shrink-0">
                    <img
                      src={resolveAssetUrl(item.image)}
                      alt={item.name}
                      className="w-24 h-24 rounded-xl object-cover bg-[#101c33]"
                    />
                  </Link>

                  <div className="flex-1 min-w-0 space-y-1">
                    <Link
                      to={getProductUrl(item)}
                      className="text-base font-bold text-white hover:text-sky-300 transition-colors"
                    >
                      {item.name}
                    </Link>
                    <p className="text-xs text-slate-400">
                      {item.brand} • {item.category}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/40"
                          style={{ backgroundColor: item.selectedColor }}
                        />
                        {getColorName(item.selectedColor)}
                      </span>
                      {variantTags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-slate-300"
                        >
                          {tag}
                        </span>
                      ))}
                      <span className="text-xs font-semibold text-sky-300 ml-1">
                        ${Number(item.price).toFixed(2)} each
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-5 w-full sm:w-auto pt-2 sm:pt-0">
                    <div className="inline-flex items-center gap-3 bg-[#091224] border border-white/10 rounded-xl px-3 py-2">
                      <button
                        onClick={() => updateCartQty(item.id, item.selectedColor, -1, item.variantKey)}
                        className="text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-sm font-bold text-white min-w-[20px] text-center">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateCartQty(item.id, item.selectedColor, 1, item.variantKey)}
                        className="text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-right min-w-[80px]">
                      <p className="text-base font-bold text-white">
                        ${(item.price * item.quantity).toFixed(2)}
                      </p>
                    </div>

                    <button
                      onClick={() => removeFromCart(item.id, item.selectedColor, item.variantKey)}
                      className="p-2 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
                );
              })}
            </AnimatePresence>

            <div className="flex justify-end pt-2">
              <button
                onClick={clearCart}
                className="text-xs text-slate-400 hover:text-rose-400 cursor-pointer"
              >
                Clear Entire Cart
              </button>
            </div>
          </div>

          {/* Right Order Summary */}
          <div className="lg:col-span-4 glass-card rounded-3xl p-6 space-y-5 lg:sticky lg:top-24">
            <h2 className="text-lg font-bold text-white">Order Summary</h2>

            <form onSubmit={handleApplyPromo} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Promo code (e.g. AUREXA10)"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-3 py-2.5 text-xs font-mono text-white placeholder:font-sans focus:outline-none focus:border-sky-500"
                />
              </div>
              <button
                type="submit"
                disabled={applying}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
              >
                {applying ? '...' : 'Apply'}
              </button>
            </form>

            <div className="space-y-2.5 text-sm pt-2 border-t border-white/10">
              <div className="flex justify-between text-slate-400">
                <span>Subtotal</span>
                <span className="text-white">${cartSubtotal.toFixed(2)}</span>
              </div>
              {appliedPromo && (
                <div className="flex justify-between text-[#b4f02e]">
                  <span>Discount ({appliedPromo.code})</span>
                  <span>-${discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-400">
                <span>Express Delivery</span>
                <span className="text-white">
                  {shippingCost === 0 ? 'FREE' : `$${shippingCost.toFixed(2)}`}
                </span>
              </div>
              <div className="flex justify-between text-lg font-bold text-white pt-3 border-t border-white/10">
                <span>Estimated Total</span>
                <span>${finalTotal.toFixed(2)}</span>
              </div>
            </div>

            <button
              onClick={() => navigate('/checkout')}
              className="w-full py-3.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(180,240,46,0.25)] cursor-pointer"
            >
              Proceed to Checkout <ArrowRight className="w-4 h-4" />
            </button>

            <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              256-Bit SSL Encrypted Checkout
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
