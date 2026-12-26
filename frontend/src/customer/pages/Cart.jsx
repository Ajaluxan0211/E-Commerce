import React, { useEffect, useMemo, useState } from 'react';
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
  Bookmark,
  Heart,
  CheckCircle2,
  AlertCircle,
  X,
  Truck,
  RotateCcw,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { resolveAssetUrl } from '../../shared/api/api';
import { getColorName, getProductUrl, formatPromoBadge } from '../../shared/utils/productHelpers';
import ProductCard from '../components/ProductCard';

function QuantityControl({ item, cart, updateCartQty, setCartItemQuantity }) {
  const [draft, setDraft] = useState(String(item.quantity));

  useEffect(() => {
    setDraft(String(item.quantity));
  }, [item.quantity]);

  // Calculate remaining stock available for this specific variant given total SKU stock
  const otherVariantsQty = useMemo(() => {
    return cart
      .filter((c) => Number(c.id) === Number(item.id) && c.variantKey !== item.variantKey)
      .reduce((sum, c) => sum + (Number(c.quantity) || 1), 0);
  }, [cart, item.id, item.variantKey]);

  const availableForVariant =
    item.stock !== undefined && item.stock !== null
      ? Math.max(0, Number(item.stock) - otherVariantsQty)
      : 99;
  const maxForVariant = Math.max(1, availableForVariant);

  const commitDraft = () => {
    const parsed = Number(draft);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setDraft(String(item.quantity));
      setCartItemQuantity(item.variantKey, 1);
      return;
    }
    const clean = Math.floor(parsed);
    setCartItemQuantity(item.variantKey, clean);
    setDraft(String(Math.min(maxForVariant, clean)));
  };

  return (
    <div className="inline-flex items-center bg-[#091224] border border-white/15 rounded-xl px-2 py-1.5">
      <button
        type="button"
        disabled={item.quantity <= 1}
        onClick={() => updateCartQty(item.id, item.selectedColor, -1, item.variantKey)}
        aria-label="Decrease quantity"
        className="p-1.5 text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
      >
        <Minus className="w-3.5 h-3.5" />
      </button>

      <input
        type="number"
        min="1"
        max={maxForVariant}
        aria-label={`Quantity for ${item.name}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitDraft();
          }
        }}
        className="w-11 text-center bg-transparent text-sm font-bold text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />

      <button
        type="button"
        disabled={item.quantity >= availableForVariant || !item.inStock}
        onClick={() => updateCartQty(item.id, item.selectedColor, 1, item.variantKey)}
        aria-label="Increase quantity"
        className="p-1.5 text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export default function Cart() {
  const navigate = useNavigate();
  const {
    products,
    publicPromos,
    cart,
    savedForLater,
    wishlist,
    cartCount,
    updateCartQty,
    setCartItemQuantity,
    removeFromCart,
    clearCart,
    saveForLater,
    moveToCartFromSaved,
    removeSavedForLater,
    toggleWishlist,
    appliedPromo,
    applyCoupon,
    removeCoupon,
    validateCartForCheckout,
    originalSubtotal,
    productDiscountAmount,
    cartSubtotal,
    couponDiscountAmount,
    totalDiscountAmount,
    discountedSubtotal,
    deliveryCharges,
    taxRatePercent,
    taxAmount,
    finalPayableTotal,
    freeShippingThreshold,
    lowStockThreshold,
    currencySymbol,
  } = useStore();
  const currency = currencySymbol || '$';

  const [couponInput, setCouponInput] = useState(appliedPromo?.code || '');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState(null); // { type: 'success' | 'error', text: string }
  const [validatingCheckout, setValidatingCheckout] = useState(false);
  const [checkoutIssues, setCheckoutIssues] = useState([]);

  useEffect(() => {
    if (appliedPromo?.code) {
      setCouponInput(appliedPromo.code);
    }
  }, [appliedPromo?.code]);

  const recommendedProducts = useMemo(() => {
    const cartIds = new Set(cart.map((i) => Number(i.id)));
    const list = products.filter((p) => !cartIds.has(Number(p.id)) && p.inStock !== false);
    return (list.length > 0 ? list : products).slice(0, 4);
  }, [products, cart]);

  const handleCouponSubmit = async (e, codeOverride = null) => {
    if (e) e.preventDefault();
    const targetCode = (codeOverride ?? couponInput).trim().toUpperCase();
    if (!targetCode) {
      setCouponFeedback({ type: 'error', text: 'Enter a valid coupon code first.' });
      return;
    }

    setApplyingCoupon(true);
    setCouponFeedback(null);
    const res = await applyCoupon(targetCode);
    setApplyingCoupon(false);

    if (res.ok) {
      setCouponInput(res.promo.code);
      setCouponFeedback({
        type: 'success',
        text: `Coupon ${res.promo.code} active — ${formatPromoBadge(res.promo, currency)} applied!`,
      });
    } else {
      setCouponFeedback({
        type: 'error',
        text: res.error || 'Invalid or expired coupon code.',
      });
    }
  };

  const handleRemoveCoupon = () => {
    removeCoupon();
    setCouponInput('');
    setCouponFeedback(null);
  };

  const handleProceedToCheckout = async () => {
    if (cart.length === 0) return;
    setValidatingCheckout(true);
    setCheckoutIssues([]);
    const check = await validateCartForCheckout();
    setValidatingCheckout(false);

    if (!check.valid) {
      setCheckoutIssues(check.issues || ['Please review cart stock availability before checkout.']);
      return;
    }
    navigate('/checkout');
  };

  const shippingProgressPct =
    freeShippingThreshold > 0
      ? Math.min(100, Math.round((discountedSubtotal / freeShippingThreshold) * 100))
      : 100;

  return (
    <div className="pt-28 pb-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-[#b4f02e]">
            Your Bag ({cartCount} {cartCount === 1 ? 'Item' : 'Items'})
          </span>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-white mt-1">
            Shopping Cart
          </h1>
        </div>

        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs sm:text-sm font-semibold text-sky-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Continue Shopping
        </Link>
      </div>

      {/* ==================== EMPTY CART EXPERIENCE ==================== */}
      {cart.length === 0 ? (
        <div className="space-y-14">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card rounded-3xl p-10 sm:p-16 text-center space-y-6 border border-white/10 relative overflow-hidden"
          >
            <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-sky-500/10 blur-3xl" />

            {/* Custom Cart Illustration */}
            <div className="relative mx-auto w-24 h-24 rounded-3xl bg-gradient-to-br from-sky-500/20 to-[#b4f02e]/15 border border-sky-400/30 flex items-center justify-center shadow-[0_0_40px_rgba(14,165,233,0.18)]">
              <ShoppingBag className="w-11 h-11 text-[#b4f02e]" />
              <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-[#071326] border border-white/15 text-xs font-bold text-sky-300 flex items-center justify-center">
                0
              </span>
            </div>

            <div className="space-y-2 max-w-md mx-auto">
              <h2 className="text-2xl sm:text-3xl font-bold text-white">Your cart is empty</h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Looks like you haven’t added anything to your cart yet. Explore electronics,
                photography gear, fashion, beauty, and home essentials below.
              </p>
            </div>

            <div className="pt-1">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm shadow-[0_8px_24px_rgba(180,240,46,0.28)] transition-all"
              >
                <span>Continue Shopping</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>

          {/* Saved for Later when cart is empty */}
          {savedForLater.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Bookmark className="w-5 h-5 text-sky-400" />
                Saved for Later ({savedForLater.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {savedForLater.map((saved) => {
                  const v = saved.selectedVariations || {};
                  const vTags = [v.size, v.model, v.storage].filter(Boolean);
                  return (
                    <div
                      key={saved.variantKey}
                      className="glass-card rounded-2xl p-4 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={resolveAssetUrl(saved.image)}
                          alt={saved.name}
                          className="w-16 h-16 rounded-xl object-cover bg-[#101c33] shrink-0"
                        />
                        <div className="min-w-0">
                          <Link
                            to={getProductUrl(saved)}
                            className="text-sm font-bold text-white hover:text-sky-300 truncate block"
                          >
                            {saved.name}
                          </Link>
                          <p className="text-xs text-slate-400">
                            {getColorName(saved.selectedColor)}
                            {vTags.length > 0 ? ` • ${vTags.join(' • ')}` : ''}
                          </p>
                          <p className="text-sm font-bold text-[#b4f02e] mt-0.5">
                            ${Number(saved.price).toFixed(2)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveToCartFromSaved(saved)}
                          className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold cursor-pointer"
                        >
                          Move to Cart
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSavedForLater(saved.variantKey)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                          aria-label="Remove saved item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Recommended Products on Empty Cart */}
          {recommendedProducts.length > 0 && (
            <section className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-widest text-sky-400">
                    Picked For You
                  </span>
                  <h2 className="text-2xl font-bold text-white mt-1">Recommended Products</h2>
                </div>
                <Link
                  to="/shop"
                  className="text-xs sm:text-sm font-semibold text-sky-400 hover:text-[#b4f02e]"
                >
                  View All →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {recommendedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* ==================== POPULATED SHOPPING CART ==================== */
        <div className="space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Free-Shipping Meter + Cart Line Items */}
            <div className="lg:col-span-8 space-y-4">
              {/* Free Delivery Progress Banner */}
              <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-2.5 border border-sky-400/20">
                <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                  <div className="flex items-center gap-2 text-slate-200">
                    <Truck className="w-4 h-4 text-[#b4f02e] shrink-0" />
                    {discountedSubtotal >= freeShippingThreshold ? (
                      <span>
                        You’ve unlocked <strong className="text-[#b4f02e]">FREE Standard Delivery</strong>!
                      </span>
                    ) : (
                      <span>
                        Add{' '}
                        <strong className="text-white">
                          {currency}{(freeShippingThreshold - discountedSubtotal).toFixed(2)}
                        </strong>{' '}
                        more to qualify for <strong className="text-sky-300">FREE Standard Delivery</strong>
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono font-bold text-sky-300">
                    {shippingProgressPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${shippingProgressPct}%` }}
                    transition={{ duration: 0.4 }}
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-[#b4f02e]"
                  />
                </div>
              </div>

              {/* Validation Issues Banner (if stock/availability changed) */}
              {checkoutIssues.length > 0 && (
                <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/30 space-y-1.5 text-xs text-rose-200">
                  <div className="flex items-center gap-2 font-bold text-white">
                    <AlertCircle className="w-4 h-4 text-rose-400" />
                    <span>Please review your cart before proceeding:</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 pl-1">
                    {checkoutIssues.map((iss, idx) => (
                      <li key={idx}>{iss}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Active Cart Line Items */}
              <AnimatePresence>
                {cart.map((item) => {
                  const v = item.selectedVariations || {};
                  const variationPills = [
                    { label: 'Color', value: getColorName(item.selectedColor), colorHex: item.selectedColor },
                    v.size ? { label: 'Size', value: v.size } : null,
                    v.model ? { label: 'Model', value: v.model } : null,
                    v.storage ? { label: 'Storage', value: v.storage } : null,
                  ].filter(Boolean);

                  const unitPrice = Number(item.price) || 0;
                  const unitOrig = Math.max(unitPrice, Number(item.originalPrice) || unitPrice);
                  const hasMarkdown = unitOrig > unitPrice;
                  const lineSubtotal = unitPrice * item.quantity;
                  const lineOrigSubtotal = unitOrig * item.quantity;
                  const isWishlisted = wishlist.includes(item.id);
                  const itemOutOfStock = !item.inStock || (item.stock !== undefined && item.stock <= 0);

                  return (
                    <motion.div
                      layout
                      key={item.variantKey}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -30 }}
                      className={`glass-card rounded-2xl p-4 sm:p-5 border transition-colors ${
                        itemOutOfStock ? 'border-rose-500/40' : 'border-white/10'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row gap-4 sm:gap-5">
                        {/* Product Thumbnail */}
                        <Link to={getProductUrl(item)} className="shrink-0 self-start">
                          <img
                            src={resolveAssetUrl(item.image)}
                            alt={item.name}
                            className={`w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover bg-[#101c33] border border-white/10 ${
                              itemOutOfStock ? 'opacity-50 grayscale' : ''
                            }`}
                          />
                        </Link>

                        {/* Details & Actions */}
                        <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-bold uppercase tracking-wider text-sky-400">
                                  {item.brand || 'AUREXA'}
                                </span>
                                <span className="text-slate-600">•</span>
                                <span className="text-slate-400">{item.category}</span>
                                {itemOutOfStock ? (
                                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300">
                                    Out of Stock
                                  </span>
                                ) : item.stock !== undefined && item.stock <= (lowStockThreshold || 10) ? (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                                    Only {item.stock} left
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-semibold text-emerald-400">
                                    In Stock
                                  </span>
                                )}
                              </div>

                              <Link
                                to={getProductUrl(item)}
                                className="text-base sm:text-lg font-bold text-white hover:text-sky-300 transition-colors block"
                              >
                                {item.name}
                              </Link>

                              {/* Selected Variations Pills */}
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {variationPills.map((vp) => (
                                  <span
                                    key={`${vp.label}-${vp.value}`}
                                    className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-lg bg-[#0a1426] border border-white/10 text-slate-200"
                                  >
                                    {vp.colorHex && (
                                      <span
                                        className="w-3 h-3 rounded-full border border-white/40"
                                        style={{ backgroundColor: vp.colorHex }}
                                      />
                                    )}
                                    <span className="text-slate-400">{vp.label}:</span>
                                    <strong className="font-semibold text-white">{vp.value}</strong>
                                  </span>
                                ))}
                              </div>
                            </div>

                            {/* Unit & Line Pricing */}
                            <div className="sm:text-right shrink-0">
                              <p className="text-lg font-bold text-white">
                                {currency}{lineSubtotal.toFixed(2)}
                              </p>
                              {hasMarkdown && (
                                <p className="text-xs text-slate-500 line-through">
                                  {currency}{lineOrigSubtotal.toFixed(2)}
                                </p>
                              )}
                              <p className="text-xs text-slate-400 mt-0.5">
                                {currency}{unitPrice.toFixed(2)} / unit
                              </p>
                            </div>
                          </div>

                          {/* Bottom Controls: Quantity + Save for Later / Wishlist / Remove */}
                          <div className="pt-3 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
                            <QuantityControl
                              item={item}
                              cart={cart}
                              updateCartQty={updateCartQty}
                              setCartItemQuantity={setCartItemQuantity}
                            />

                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => saveForLater(item)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-slate-300 hover:text-sky-300 border border-white/10 transition-colors cursor-pointer"
                              >
                                <Bookmark className="w-3.5 h-3.5" />
                                <span>Save for Later</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => toggleWishlist(item)}
                                title={isWishlisted ? 'Remove from Wishlist' : 'Save to Wishlist'}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                                  isWishlisted
                                    ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                                    : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-slate-300'
                                }`}
                              >
                                <Heart
                                  className={`w-3.5 h-3.5 ${
                                    isWishlisted ? 'fill-rose-500 text-rose-500' : ''
                                  }`}
                                />
                                <span className="hidden sm:inline">
                                  {isWishlisted ? 'Wishlisted' : 'Wishlist'}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  removeFromCart(item.id, item.selectedColor, item.variantKey)
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-400/20 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {/* Bottom Cart Toolbar */}
              <div className="flex items-center justify-between pt-2">
                <Link
                  to="/shop"
                  className="text-xs font-semibold text-sky-400 hover:text-[#b4f02e] transition-colors"
                >
                  + Add More Products
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    clearCart();
                    setCouponInput('');
                    setCouponFeedback(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Clear Entire Cart
                </button>
              </div>

              {/* Saved for Later List */}
              {savedForLater.length > 0 && (
                <div className="pt-8 space-y-4">
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <Bookmark className="w-4 h-4 text-sky-400" />
                    Saved for Later ({savedForLater.length})
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {savedForLater.map((saved) => {
                      const v = saved.selectedVariations || {};
                      const vTags = [v.size, v.model, v.storage].filter(Boolean);
                      return (
                        <div
                          key={saved.variantKey}
                          className="glass-card rounded-2xl p-4 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={resolveAssetUrl(saved.image)}
                              alt={saved.name}
                              className="w-14 h-14 rounded-xl object-cover bg-[#101c33] shrink-0"
                            />
                            <div className="min-w-0">
                              <Link
                                to={getProductUrl(saved)}
                                className="text-xs font-bold text-white hover:text-sky-300 truncate block"
                              >
                                {saved.name}
                              </Link>
                              <p className="text-[11px] text-slate-400 truncate">
                                {getColorName(saved.selectedColor)}
                                {vTags.length > 0 ? ` • ${vTags.join(' • ')}` : ''}
                              </p>
                              <p className="text-xs font-bold text-[#b4f02e] mt-0.5">
                                ${Number(saved.price).toFixed(2)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveToCartFromSaved(saved)}
                              className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold cursor-pointer"
                            >
                              Move to Cart
                            </button>
                            <button
                              type="button"
                              onClick={() => removeSavedForLater(saved.variantKey)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                              aria-label="Remove saved item"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Coupon System & Dynamic Order Summary */}
            <aside className="lg:col-span-4 glass-card rounded-3xl p-6 sm:p-7 space-y-6 lg:sticky lg:top-24 border border-white/10">
              <h2 className="text-lg font-bold text-white">Order Summary</h2>

              {/* Coupon & Discount System */}
              <div className="space-y-3">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Promo / Coupon Code
                </label>

                {appliedPromo ? (
                  <div className="p-3.5 rounded-2xl bg-[#b4f02e]/10 border border-[#b4f02e]/35 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-[#b4f02e] shrink-0" />
                      <div className="text-xs min-w-0">
                        <p className="font-mono font-bold text-white truncate">
                          {appliedPromo.code} ({formatPromoBadge(appliedPromo, currency)})
                        </p>
                        <p className="text-[#b4f02e]">
                          Saving {currency}{couponDiscountAmount.toFixed(2)} on this order
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      title="Remove coupon"
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-rose-500/20 text-xs font-semibold text-slate-200 hover:text-rose-200 shrink-0 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleCouponSubmit} className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Enter coupon code"
                        value={couponInput}
                        onChange={(e) => {
                          setCouponInput(e.target.value.toUpperCase());
                          if (couponFeedback) setCouponFeedback(null);
                        }}
                        className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-3 py-2.5 text-xs font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={applyingCoupon}
                      className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                    >
                      {applyingCoupon ? 'Checking...' : 'Apply'}
                    </button>
                  </form>
                )}

                {/* Valid / Invalid Coupon Feedback Message */}
                {couponFeedback && !appliedPromo && (
                  <div
                    className={`flex items-start gap-2 text-xs p-2.5 rounded-xl border ${
                      couponFeedback.type === 'error'
                        ? 'bg-rose-500/10 border-rose-400/30 text-rose-200'
                        : 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                    }`}
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{couponFeedback.text}</span>
                  </div>
                )}

                {/* Active Store Coupons from Backend */}
                {!appliedPromo && publicPromos?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] text-slate-500">Available:</span>
                    {publicPromos.slice(0, 3).map((p) => (
                      <button
                        key={p.code}
                        type="button"
                        onClick={() => handleCouponSubmit(null, p.code)}
                        className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-white/[0.05] hover:bg-[#b4f02e]/20 text-sky-300 hover:text-[#b4f02e] border border-white/10 transition-colors cursor-pointer"
                        title={
                          p.minOrder > 0
                            ? `${formatPromoBadge(p, currency)} orders over ${currency}${p.minOrder}`
                            : `${formatPromoBadge(p, currency)} any order`
                        }
                      >
                        {p.code}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Dynamic Price Breakdown */}
              <div className="space-y-2.5 text-sm pt-4 border-t border-white/10">
                <div className="flex justify-between text-slate-400">
                  <span>Original Subtotal</span>
                  <span className="text-slate-200">{currency}{originalSubtotal.toFixed(2)}</span>
                </div>

                {productDiscountAmount > 0 && (
                  <div className="flex justify-between text-emerald-300">
                    <span>Catalog Markdowns</span>
                    <span>-{currency}{productDiscountAmount.toFixed(2)}</span>
                  </div>
                )}

                {appliedPromo && couponDiscountAmount > 0 && (
                  <div className="flex justify-between text-[#b4f02e]">
                    <span>Coupon ({appliedPromo.code})</span>
                    <span>-{currency}{couponDiscountAmount.toFixed(2)}</span>
                  </div>
                )}

                {totalDiscountAmount > 0 && (
                  <div className="flex justify-between text-xs text-slate-400 pt-1 border-t border-white/[0.06]">
                    <span>Total Discount Amount</span>
                    <span className="font-semibold text-[#b4f02e]">
                      -{currency}{totalDiscountAmount.toFixed(2)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-slate-300 font-medium pt-1">
                  <span>Discounted Subtotal</span>
                  <span className="text-white">{currency}{discountedSubtotal.toFixed(2)}</span>
                </div>

                <div className="flex justify-between text-slate-400">
                  <span>Delivery Charges</span>
                  <span className={deliveryCharges === 0 ? 'font-bold text-[#b4f02e]' : 'text-white'}>
                    {deliveryCharges === 0 ? 'FREE' : `${currency}${deliveryCharges.toFixed(2)}`}
                  </span>
                </div>

                <div className="flex justify-between text-slate-400">
                  <span>
                    Estimated Tax{taxRatePercent > 0 ? ` (${taxRatePercent}%)` : ''}
                  </span>
                  <span className="text-white">{currency}{taxAmount.toFixed(2)}</span>
                </div>

                <div className="flex justify-between items-baseline text-lg font-bold text-white pt-3 border-t border-white/15">
                  <span>Final Payable Total</span>
                  <span className="text-2xl text-[#b4f02e]">{currency}{finalPayableTotal.toFixed(2)}</span>
                </div>
              </div>

              {/* Proceed to Checkout */}
              <button
                type="button"
                disabled={cart.length === 0 || validatingCheckout}
                onClick={handleProceedToCheckout}
                className="w-full py-3.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(180,240,46,0.25)] disabled:opacity-50 transition-all cursor-pointer"
              >
                <span>
                  {validatingCheckout ? 'Validating Stock & Prices...' : 'Proceed to Checkout'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                256-Bit SSL Encrypted • Live Stock Verified
              </p>
            </aside>
          </div>

          {/* Recommended Add-Ons below active cart */}
          {recommendedProducts.length > 0 && (
            <section className="space-y-6 pt-8 border-t border-white/10">
              <div className="flex items-center justify-between">
                <h2 className="text-xl sm:text-2xl font-bold text-white">
                  You Might Also Like
                </h2>
                <Link
                  to="/shop"
                  className="text-xs sm:text-sm font-semibold text-sky-400 hover:text-[#b4f02e]"
                >
                  Explore More →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {recommendedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
