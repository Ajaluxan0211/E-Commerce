import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CreditCard,
  Building2,
  Banknote,
  Lock,
  CheckCircle2,
  Truck,
  Zap,
  ArrowLeft,
  AlertCircle,
  ShieldCheck,
  MapPin,
  User,
  Package,
  Copy,
  Check,
  ShoppingBag,
  Tag,
  Calendar,
  Info,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { submitOrder, resolveAssetUrl, fetchSavedAddresses } from '../../shared/api/api';
import { getColorName, formatPromoBadge } from '../../shared/utils/productHelpers';

const COUNTRIES = [
  'United States',
  'Sri Lanka',
  'United Kingdom',
  'Canada',
  'Australia',
  'Germany',
  'France',
  'India',
  'Singapore',
  'United Arab Emirates',
  'Japan',
];

const PAYMENT_METHODS = [
  {
    id: 'Cash on Delivery',
    label: 'Cash on Delivery (Demo)',
    subtitle: 'Simulated pay on doorstep arrival',
    icon: Banknote,
    available: true,
  },
  {
    id: 'Bank Transfer',
    label: 'Direct Bank Transfer (Demo)',
    subtitle: 'Simulated deposit verification',
    icon: Building2,
    available: true,
  },
  {
    id: 'Credit / Debit Card',
    label: 'Credit / Debit Card',
    subtitle: 'Disabled — no live card gateway',
    icon: CreditCard,
    available: false,
  },
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS_REGEX = /^[0-9+\-\s()]{7,25}$/;

function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `chk-${crypto.randomUUID()}`;
  }
  return `chk-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function formatOrderDate(rawDate) {
  if (!rawDate) return new Date().toLocaleString();
  const normalized = rawDate.includes('T') ? rawDate : `${rawDate.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return rawDate;
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatVariationChips(selectedColor, selectedVariations = {}) {
  const chips = [];
  if (selectedColor) {
    chips.push({ label: 'Color', value: getColorName(selectedColor), hex: selectedColor });
  }
  if (selectedVariations?.size) {
    chips.push({ label: 'Size', value: selectedVariations.size });
  }
  if (selectedVariations?.model) {
    chips.push({ label: 'Model', value: selectedVariations.model });
  }
  if (selectedVariations?.storage) {
    chips.push({ label: 'Storage', value: selectedVariations.storage });
  }
  return chips;
}

export default function Checkout() {
  const navigate = useNavigate();
  const {
    cart,
    cartCount,
    appliedPromo,
    applyCoupon,
    removeCoupon,
    originalSubtotal,
    productDiscountAmount,
    couponDiscountAmount,
    discountedSubtotal,
    deliveryOption,
    setDeliveryOption,
    standardDeliveryCharge,
    expressDeliveryCharge,
    deliveryCharges,
    freeShippingThreshold,
    currencySymbol,
    taxRatePercent,
    taxAmount,
    finalPayableTotal,
    validateCartForCheckout,
    clearCart,
    refreshProducts,
    user,
    notify,
  } = useStore();

  const [customerInfo, setCustomerInfo] = useState({
    fullName: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
  });

  const [shippingAddress, setShippingAddress] = useState({
    addressLine1: user?.address || '',
    addressLine2: '',
    city: user?.city || '',
    district: '',
    postalCode: '',
    country: 'United States',
  });
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);

  const applySavedAddress = (addr) => {
    if (!addr) return;
    setSelectedAddressId(addr.id);
    setCustomerInfo((prev) => ({
      ...prev,
      fullName: addr.fullName || prev.fullName,
      phone: addr.phone || prev.phone,
    }));
    setShippingAddress({
      addressLine1: addr.addressLine1 || '',
      addressLine2: addr.addressLine2 || '',
      city: addr.city || '',
      district: addr.district || '',
      postalCode: addr.postalCode || '',
      country: addr.country || 'United States',
    });
    setFieldErrors({});
  };

  // Pre-fill customer fields and load saved addresses when authenticated user profile finishes loading
  useEffect(() => {
    if (!user) return;
    setCustomerInfo((prev) => ({
      fullName: prev.fullName || user.name || '',
      email: prev.email || user.email || '',
      phone: prev.phone || user.phone || '',
    }));
    setShippingAddress((prev) => ({
      ...prev,
      addressLine1: prev.addressLine1 || user.address || '',
      city: prev.city || user.city || '',
    }));

    let active = true;
    fetchSavedAddresses()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefault) || list[0];
        if (def) {
          setSelectedAddressId(def.id);
          setCustomerInfo((prev) => ({
            ...prev,
            fullName: def.fullName || prev.fullName || user.name || '',
            phone: def.phone || prev.phone || user.phone || '',
          }));
          setShippingAddress({
            addressLine1: def.addressLine1 || '',
            addressLine2: def.addressLine2 || '',
            city: def.city || '',
            district: def.district || '',
            postalCode: def.postalCode || '',
            country: def.country || 'United States',
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const [paymentMethod, setPaymentMethod] = useState('Cash on Delivery');
  const [transferReference, setTransferReference] = useState('');

  // Optional inline coupon control inside checkout summary
  const [couponInput, setCouponInput] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponMessage, setCouponMessage] = useState(null);

  const [fieldErrors, setFieldErrors] = useState({});
  const [validationErrors, setValidationErrors] = useState([]);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingLockRef = useRef(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());

  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const updateCustomerField = (key, value) => {
    setCustomerInfo((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const updateAddressField = (key, value) => {
    setShippingAddress((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const validateFields = () => {
    const errors = {};
    const fullName = customerInfo.fullName.trim();
    const email = customerInfo.email.trim();
    const phone = customerInfo.phone.trim();
    const phoneDigits = phone.replace(/\D/g, '');

    if (fullName.length < 2) {
      errors.fullName = 'Enter your full name (at least 2 characters).';
    }
    if (!EMAIL_REGEX.test(email)) {
      errors.email = 'Enter a valid email address (e.g. name@example.com).';
    }
    if (!PHONE_CHARS_REGEX.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
      errors.phone = 'Enter a valid phone number containing 7 to 15 digits.';
    }

    if (shippingAddress.addressLine1.trim().length < 4) {
      errors.addressLine1 = 'Street address line 1 is required.';
    }
    if (shippingAddress.city.trim().length < 2) {
      errors.city = 'City is required.';
    }
    if (shippingAddress.district.trim().length < 2) {
      errors.district = 'District / State / Province is required.';
    }
    const postal = shippingAddress.postalCode.trim();
    if (postal.length < 3 || postal.length > 12) {
      errors.postalCode = 'Enter a valid postal / ZIP code (3–12 characters).';
    }
    if (shippingAddress.country.trim().length < 2) {
      errors.country = 'Select a destination country.';
    }

    const selectedPayObj = PAYMENT_METHODS.find((m) => m.id === paymentMethod);
    if (!selectedPayObj || !selectedPayObj.available) {
      errors.paymentMethod =
        'Online card payment is not active because no live payment gateway is configured. Please select Cash on Delivery or Direct Bank Transfer.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleApplyCoupon = async () => {
    if (!couponInput.trim() || couponBusy) return;
    setCouponBusy(true);
    setCouponMessage(null);
    const res = await applyCoupon(couponInput);
    if (res.ok) {
      setCouponInput('');
      setCouponMessage({
        type: 'success',
        text: `Coupon ${res.promo.code} applied (-${formatPromoBadge(res.promo, currencySymbol || '$')}).`,
      });
    } else {
      setCouponMessage({ type: 'error', text: res.error });
    }
    setCouponBusy(false);
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (submittingLockRef.current || submitting) return;

    setSubmitError('');
    setValidationErrors([]);

    if (cart.length === 0) {
      setSubmitError('Your cart is empty. Add products before placing an order.');
      return;
    }

    if (!validateFields()) {
      setSubmitError('Please review the highlighted customer, shipping, or payment fields.');
      return;
    }

    submittingLockRef.current = true;
    setSubmitting(true);

    try {
      // 1. Re-validate live stock, product prices, and coupon eligibility against backend
      const check = await validateCartForCheckout();
      if (!check.valid) {
        setValidationErrors(
          check.issues || [
            'Cart prices, stock, or coupon eligibility changed — please review your updated summary.',
          ]
        );
        setIdempotencyKey(createIdempotencyKey());
        return;
      }

      // 2. Build clean order payload (backend remains authoritative for all prices & totals)
      const orderItems = cart.map((item) => ({
        id: item.id,
        quantity: item.quantity,
        image: item.image,
        selectedColor: item.selectedColor,
        selectedVariations: item.selectedVariations || {},
      }));

      const createdOrder = await submitOrder({
        items: orderItems,
        promoCode: appliedPromo?.code || null,
        deliveryMethod: deliveryOption,
        customer: {
          fullName: customerInfo.fullName.trim(),
          email: customerInfo.email.trim(),
          phone: customerInfo.phone.trim(),
          addressLine1: shippingAddress.addressLine1.trim(),
          addressLine2: shippingAddress.addressLine2.trim(),
          city: shippingAddress.city.trim(),
          district: shippingAddress.district.trim(),
          postalCode: shippingAddress.postalCode.trim(),
          country: shippingAddress.country.trim(),
        },
        payment: {
          method: paymentMethod,
          transferReference: paymentMethod === 'Bank Transfer' ? transferReference.trim() : '',
        },
        idempotencyKey,
      });

      // 3. Clear cart ONLY after successful order creation on backend
      setConfirmedOrder(createdOrder);
      clearCart();
      await refreshProducts();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      notify(`Order ${createdOrder.orderNumber} confirmed!`);
    } catch (err) {
      const msg = err?.message || 'Unable to place order. Your cart has been preserved.';
      setSubmitError(msg);
      if (!msg.toLowerCase().includes('already been submitted')) {
        setIdempotencyKey(createIdempotencyKey());
      }
      notify(msg, 'info');
    } finally {
      setSubmitting(false);
      submittingLockRef.current = false;
    }
  };

  const handleCopyOrderRef = () => {
    if (!confirmedOrder?.orderNumber) return;
    navigator.clipboard?.writeText(confirmedOrder.orderNumber).then(() => {
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2200);
    });
  };

  // ==================== ORDER CONFIRMATION VIEW ====================
  if (confirmedOrder) {
    const statusLabel = (confirmedOrder.status || 'pending_verification').replace(/_/g, ' ');
    const deliveryLabel =
      confirmedOrder.deliveryMethod === 'express'
        ? 'Express Priority Delivery (1–2 Business Days)'
        : 'Standard Delivery (3–5 Business Days)';

    return (
      <div className="pt-28 pb-20 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-3xl p-6 sm:p-10 space-y-8 border border-emerald-400/25"
        >
          {/* Header Banner */}
          <div className="text-center space-y-3 pb-6 border-b border-white/10">
            <div className="w-16 h-16 rounded-2xl bg-[#b4f02e]/15 border border-[#b4f02e]/40 flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(180,240,46,0.2)]">
              <CheckCircle2 className="w-9 h-9 text-[#b4f02e]" />
            </div>
            <span className="inline-block text-xs font-bold uppercase tracking-widest text-[#b4f02e]">
              Order Successfully Confirmed
            </span>
            <h1 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-white">
              Thank You, {confirmedOrder.customer?.fullName}!
            </h1>
            <p className="text-sm text-slate-300 max-w-xl mx-auto">
              Your demonstration order has been securely recorded with reference{' '}
              <strong className="font-mono text-sky-300">{confirmedOrder.orderNumber}</strong>. A
              confirmation record is linked to{' '}
              <span className="text-white font-medium">{confirmedOrder.customer?.email}</span>.
            </p>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-500/10 border border-sky-400/25 text-xs text-sky-200">
              <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>
                Demonstration Mode — Simulated payment only. No real money or card charges occur.
              </span>
            </div>
          </div>

          {/* Key Metadata Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
            <div className="p-4 rounded-2xl bg-[#0b1528] border border-white/10 space-y-1">
              <span className="text-slate-400 block">Order Reference</span>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-white">
                  {confirmedOrder.orderNumber}
                </span>
                <button
                  type="button"
                  onClick={handleCopyOrderRef}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sky-300 cursor-pointer"
                  title="Copy Order Reference"
                >
                  {copiedRef ? <Check className="w-3.5 h-3.5 text-[#b4f02e]" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#0b1528] border border-white/10 space-y-1">
              <span className="text-slate-400 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-sky-400" /> Order Date
              </span>
              <span className="font-semibold text-white block text-xs">
                {formatOrderDate(confirmedOrder.createdAt)}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-[#0b1528] border border-white/10 space-y-1">
              <span className="text-slate-400 block">Order Status</span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-sky-500/15 text-sky-300 border border-sky-400/30">
                {statusLabel}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-[#0b1528] border border-white/10 space-y-1">
              <span className="text-slate-400 block">Payment Status</span>
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${
                    confirmedOrder.paymentStatus === 'paid'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                  }`}
                >
                  {confirmedOrder.paymentStatus}
                </span>
                <span className="text-slate-300 font-medium truncate">
                  {confirmedOrder.paymentMethod}
                </span>
              </div>
            </div>
          </div>

          {/* Delivery Destination & Payment Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-5 rounded-2xl bg-[#0b1528] border border-white/10 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> Shipping Destination
              </p>
              <p className="text-sm font-bold text-white">{confirmedOrder.customer?.fullName}</p>
              <p className="text-slate-300">
                {confirmedOrder.customer?.addressLine1 || confirmedOrder.customer?.address}
              </p>
              {confirmedOrder.customer?.addressLine2 && (
                <p className="text-slate-300">{confirmedOrder.customer.addressLine2}</p>
              )}
              <p className="text-slate-300">
                {[
                  confirmedOrder.customer?.cityName || confirmedOrder.customer?.city,
                  confirmedOrder.customer?.district,
                  confirmedOrder.customer?.postalCode,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
              {confirmedOrder.customer?.country && (
                <p className="text-slate-200 font-semibold">{confirmedOrder.customer.country}</p>
              )}
              <p className="text-slate-400 pt-1">
                Phone: {confirmedOrder.customer?.phone} • {confirmedOrder.customer?.email}
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#0b1528] border border-white/10 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#b4f02e] flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5" /> Fulfillment & Payment Summary
              </p>
              <div className="space-y-1.5 text-slate-300">
                <p>
                  <span className="text-slate-400">Delivery Method:</span>{' '}
                  <span className="text-white font-semibold">{deliveryLabel}</span>
                </p>
                <p>
                  <span className="text-slate-400">Estimated Window:</span>{' '}
                  <span className="text-white font-medium">
                    {confirmedOrder.estimatedDelivery || '3–5 Business Days'}
                  </span>
                </p>
                <p>
                  <span className="text-slate-400">Payment Method:</span>{' '}
                  <span className="text-white font-semibold">{confirmedOrder.paymentMethod}</span>
                </p>
                {confirmedOrder.payment?.transactionId && (
                  <p>
                    <span className="text-slate-400">Payment Record ID:</span>{' '}
                    <span className="font-mono text-sky-300">
                      {confirmedOrder.payment.transactionId}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Purchased Products Breakdown */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Package className="w-4 h-4 text-sky-400" /> Purchased Items (
              {confirmedOrder.items?.length || 0})
            </h2>
            <div className="space-y-2.5">
              {(confirmedOrder.items || []).map((item) => {
                const chips = formatVariationChips(item.selectedColor, item.selectedVariations);
                const lineSubtotal =
                  item.subtotal !== undefined
                    ? Number(item.subtotal)
                    : Number(item.price) * Number(item.quantity);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#0b1528] border border-white/10 text-xs"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img
                        src={resolveAssetUrl(item.image)}
                        alt={item.name}
                        className="w-14 h-14 rounded-xl object-cover bg-slate-900 border border-white/10 shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-bold text-white truncate">{item.name}</p>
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
                          Qty {item.quantity} × ${Number(item.price).toFixed(2)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm font-bold text-white">
                        ${lineSubtotal.toFixed(2)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Authoritative Order Totals */}
          <div className="p-5 rounded-2xl bg-[#0b1528] border border-white/10 space-y-2 text-sm">
            {Number(confirmedOrder.originalSubtotal) > Number(confirmedOrder.subtotal) && (
              <div className="flex justify-between text-slate-400">
                <span>Original Subtotal</span>
                <span>${Number(confirmedOrder.originalSubtotal).toFixed(2)}</span>
              </div>
            )}
            {Number(confirmedOrder.productDiscount) > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Product Discounts</span>
                <span>-${Number(confirmedOrder.productDiscount).toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-300">
              <span>Items Subtotal</span>
              <span>${Number(confirmedOrder.subtotal).toFixed(2)}</span>
            </div>
            {Number(confirmedOrder.discount) > 0 && (
              <div className="flex justify-between text-[#b4f02e]">
                <span>
                  Coupon Discount{confirmedOrder.promoCode ? ` (${confirmedOrder.promoCode})` : ''}
                </span>
                <span>-${Number(confirmedOrder.discount).toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-300">
              <span>Delivery Charges</span>
              <span className={Number(confirmedOrder.shippingCost) === 0 ? 'text-[#b4f02e] font-bold' : ''}>
                {Number(confirmedOrder.shippingCost) === 0
                  ? 'FREE'
                  : `$${Number(confirmedOrder.shippingCost).toFixed(2)}`}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Tax</span>
              <span>${Number(confirmedOrder.taxAmount || 0).toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-baseline text-xl font-bold text-white pt-3 border-t border-white/10">
              <span>Total Amount</span>
              <span className="text-[#b4f02e]">${Number(confirmedOrder.total).toFixed(2)}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3.5 pt-2">
            <button
              type="button"
              onClick={() => navigate(`/track-order?order=${confirmedOrder.orderNumber}`)}
              className="flex-1 py-4 px-6 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Truck className="w-4 h-4" /> Track Order
            </button>
            <Link
              to="/shop"
              className="flex-1 py-4 px-6 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ShoppingBag className="w-4 h-4" /> Continue Shopping
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  // ==================== EMPTY CART GUARD ====================
  if (cart.length === 0) {
    return (
      <div className="pt-32 pb-20 max-w-xl mx-auto px-4 text-center">
        <div className="glass-card rounded-3xl p-10 space-y-5 border border-white/10">
          <div className="w-16 h-16 rounded-2xl bg-sky-500/10 border border-sky-400/30 flex items-center justify-center mx-auto">
            <ShoppingBag className="w-8 h-8 text-sky-400" />
          </div>
          <h1 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-white">
            Your Cart is Empty
          </h1>
          <p className="text-sm text-slate-400">
            Add products to your shopping cart before proceeding to checkout.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm"
            >
              Browse Products
            </Link>
            <Link
              to="/cart"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 font-semibold text-sm"
            >
              View Cart
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const selectedPaymentMeta = PAYMENT_METHODS.find((m) => m.id === paymentMethod);
  const paymentUnsupported = selectedPaymentMeta && !selectedPaymentMeta.available;

  // ==================== MULTI-SECTION CHECKOUT FORM ====================
  return (
    <div className="pt-28 pb-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-sky-400">
            AUREXA Verified Checkout
          </span>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-white mt-1">
            Complete Your Order
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Review your items, enter delivery details, and confirm your preferred payment option.
          </p>
        </div>
        <Link
          to="/cart"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs sm:text-sm font-semibold text-sky-300"
        >
          <ArrowLeft className="w-4 h-4" /> Return to Cart
        </Link>
      </div>

      {/* Stock / Price / Coupon Revalidation Alert */}
      {validationErrors.length > 0 && (
        <div className="mb-6 p-5 rounded-2xl bg-amber-500/10 border border-amber-400/35 text-xs text-amber-100 space-y-2">
          <div className="flex items-center gap-2 font-bold text-white text-sm">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Your cart was updated with live store prices or stock availability:</span>
          </div>
          <ul className="list-disc list-inside pl-1 space-y-1 text-amber-200">
            {validationErrors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
          <p className="text-slate-300 pt-1">
            Please review the updated order summary on the right and submit again if everything looks
            good, or{' '}
            <Link to="/cart" className="font-bold text-[#b4f02e] underline">
              edit your cart
            </Link>
            .
          </p>
        </div>
      )}

      {/* Submission / Validation Error Banner */}
      {submitError && (
        <div className="mb-6 p-4 rounded-2xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-white">Unable to complete checkout</p>
            <p className="mt-0.5">{submitError}</p>
          </div>
        </div>
      )}

      <form
        onSubmit={handlePlaceOrder}
        noValidate
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        {/* LEFT COLUMN: 4 Checkout Sections */}
        <div className="lg:col-span-7 space-y-6">
          {/* SECTION 1: Customer Information */}
          <section className="glass-card rounded-3xl p-6 sm:p-8 space-y-5 border border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-xs font-bold flex items-center justify-center">
                  1
                </span>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <User className="w-4 h-4 text-sky-400" /> Customer Information
                </h2>
              </div>
              {user ? (
                <span className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 px-3 py-1 rounded-full font-medium">
                  Signed in as {user.email}
                </span>
              ) : (
                <Link
                  to="/login"
                  state={{ from: '/checkout' }}
                  className="text-xs font-semibold text-sky-400 hover:text-sky-300"
                >
                  Have an account? Sign in →
                </Link>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Full Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerInfo.fullName}
                  onChange={(e) => updateCustomerField('fullName', e.target.value)}
                  placeholder="Elena Vance"
                  className={`w-full bg-[#0c1629] border rounded-xl px-4 py-3 text-sm text-white focus:outline-none ${
                    fieldErrors.fullName
                      ? 'border-rose-400 focus:border-rose-400'
                      : 'border-white/10 focus:border-sky-500'
                  }`}
                />
                {fieldErrors.fullName && (
                  <p className="text-xs text-rose-400 mt-1">{fieldErrors.fullName}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Email Address <span className="text-rose-400">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={customerInfo.email}
                  onChange={(e) => updateCustomerField('email', e.target.value)}
                  placeholder="elena@example.com"
                  className={`w-full bg-[#0c1629] border rounded-xl px-4 py-3 text-sm text-white focus:outline-none ${
                    fieldErrors.email
                      ? 'border-rose-400 focus:border-rose-400'
                      : 'border-white/10 focus:border-sky-500'
                  }`}
                />
                {fieldErrors.email && (
                  <p className="text-xs text-rose-400 mt-1">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Phone Number <span className="text-rose-400">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={customerInfo.phone}
                  onChange={(e) => updateCustomerField('phone', e.target.value)}
                  placeholder="+1 (555) 234-8910"
                  className={`w-full bg-[#0c1629] border rounded-xl px-4 py-3 text-sm text-white focus:outline-none ${
                    fieldErrors.phone
                      ? 'border-rose-400 focus:border-rose-400'
                      : 'border-white/10 focus:border-sky-500'
                  }`}
                />
                {fieldErrors.phone && (
                  <p className="text-xs text-rose-400 mt-1">{fieldErrors.phone}</p>
                )}
              </div>
            </div>
          </section>

          {/* SECTION 2: Shipping Address */}
          <section className="glass-card rounded-3xl p-6 sm:p-8 space-y-5 border border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-xs font-bold flex items-center justify-center">
                  2
                </span>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-sky-400" /> Shipping Address
                </h2>
              </div>
              <Link
                to="/account/addresses"
                className="text-xs font-semibold text-sky-400 hover:text-sky-300"
              >
                Manage Saved Addresses →
              </Link>
            </div>

            {savedAddresses.length > 0 && (
              <div className="space-y-2.5">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                  Select a Saved Address
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {savedAddresses.map((addr) => {
                    const selected = selectedAddressId === addr.id;
                    return (
                      <button
                        type="button"
                        key={addr.id}
                        onClick={() => applySavedAddress(addr)}
                        className={`p-3.5 rounded-2xl border text-left text-xs transition-all cursor-pointer space-y-1 ${
                          selected
                            ? 'border-[#b4f02e] bg-[#b4f02e]/10 text-white'
                            : 'border-white/10 bg-[#0c1629] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{addr.label}</span>
                          {addr.isDefault && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-slate-300 truncate">{addr.fullName}</p>
                        <p className="text-slate-400 truncate">
                          {addr.addressLine1}, {addr.city}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Address Line 1 <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={shippingAddress.addressLine1}
                  onChange={(e) => updateAddressField('addressLine1', e.target.value)}
                  placeholder="742 Evergreen Boulevard"
                  className={`w-full bg-[#0c1629] border rounded-xl px-4 py-3 text-sm text-white focus:outline-none ${
                    fieldErrors.addressLine1
                      ? 'border-rose-400 focus:border-rose-400'
                      : 'border-white/10 focus:border-sky-500'
                  }`}
                />
                {fieldErrors.addressLine1 && (
                  <p className="text-xs text-rose-400 mt-1">{fieldErrors.addressLine1}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Address Line 2 <span className="text-slate-500">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={shippingAddress.addressLine2}
                  onChange={(e) => updateAddressField('addressLine2', e.target.value)}
                  placeholder="Apartment, suite, unit, building, floor, etc."
                  className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    City <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingAddress.city}
                    onChange={(e) => updateAddressField('city', e.target.value)}
                    placeholder="San Francisco"
                    className={`w-full bg-[#0c1629] border rounded-xl px-4 py-3 text-sm text-white focus:outline-none ${
                      fieldErrors.city
                        ? 'border-rose-400 focus:border-rose-400'
                        : 'border-white/10 focus:border-sky-500'
                    }`}
                  />
                  {fieldErrors.city && (
                    <p className="text-xs text-rose-400 mt-1">{fieldErrors.city}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    District / State <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingAddress.district}
                    onChange={(e) => updateAddressField('district', e.target.value)}
                    placeholder="California / Western"
                    className={`w-full bg-[#0c1629] border rounded-xl px-4 py-3 text-sm text-white focus:outline-none ${
                      fieldErrors.district
                        ? 'border-rose-400 focus:border-rose-400'
                        : 'border-white/10 focus:border-sky-500'
                    }`}
                  />
                  {fieldErrors.district && (
                    <p className="text-xs text-rose-400 mt-1">{fieldErrors.district}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Postal Code <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingAddress.postalCode}
                    onChange={(e) => updateAddressField('postalCode', e.target.value)}
                    placeholder="94107"
                    className={`w-full bg-[#0c1629] border rounded-xl px-4 py-3 text-sm text-white focus:outline-none ${
                      fieldErrors.postalCode
                        ? 'border-rose-400 focus:border-rose-400'
                        : 'border-white/10 focus:border-sky-500'
                    }`}
                  />
                  {fieldErrors.postalCode && (
                    <p className="text-xs text-rose-400 mt-1">{fieldErrors.postalCode}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Country <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={shippingAddress.country}
                    onChange={(e) => updateAddressField('country', e.target.value)}
                    className={`w-full bg-[#0c1629] border rounded-xl px-4 py-3 text-sm text-white focus:outline-none ${
                      fieldErrors.country
                        ? 'border-rose-400 focus:border-rose-400'
                        : 'border-white/10 focus:border-sky-500'
                    }`}
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.country && (
                    <p className="text-xs text-rose-400 mt-1">{fieldErrors.country}</p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 3: Delivery Options */}
          <section className="glass-card rounded-3xl p-6 sm:p-8 space-y-5 border border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-xs font-bold flex items-center justify-center">
                  3
                </span>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Truck className="w-4 h-4 text-sky-400" /> Delivery Options
                </h2>
              </div>
              {discountedSubtotal >= freeShippingThreshold && (
                <span className="text-[11px] font-bold text-[#b4f02e] bg-[#b4f02e]/10 border border-[#b4f02e]/30 px-2.5 py-1 rounded-full">
                  Qualifies for Free Standard Shipping (${freeShippingThreshold}+)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Standard Delivery */}
              <button
                type="button"
                onClick={() => setDeliveryOption('standard')}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  deliveryOption === 'standard'
                    ? 'border-[#b4f02e] bg-[#b4f02e]/10 shadow-[0_0_20px_rgba(180,240,46,0.12)]'
                    : 'border-white/10 bg-[#0c1629] hover:border-white/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Truck
                      className={`w-5 h-5 ${
                        deliveryOption === 'standard' ? 'text-[#b4f02e]' : 'text-sky-400'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-bold text-white">Standard Delivery</p>
                      <p className="text-xs text-slate-400">3–5 Business Days</p>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-bold ${
                      standardDeliveryCharge === 0 ? 'text-[#b4f02e]' : 'text-white'
                    }`}
                  >
                    {standardDeliveryCharge === 0
                      ? 'FREE'
                      : `$${standardDeliveryCharge.toFixed(2)}`}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  Tracked ground courier with signature confirmation upon delivery.
                </p>
              </button>

              {/* Express Delivery */}
              <button
                type="button"
                onClick={() => setDeliveryOption('express')}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  deliveryOption === 'express'
                    ? 'border-[#b4f02e] bg-[#b4f02e]/10 shadow-[0_0_20px_rgba(180,240,46,0.12)]'
                    : 'border-white/10 bg-[#0c1629] hover:border-white/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Zap
                      className={`w-5 h-5 ${
                        deliveryOption === 'express' ? 'text-[#b4f02e]' : 'text-sky-400'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-bold text-white">Express Priority</p>
                      <p className="text-xs text-slate-400">1–2 Business Days</p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-white">
                    ${expressDeliveryCharge.toFixed(2)}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  Priority warehouse dispatch & expedited air courier handling.
                </p>
              </button>
            </div>
          </section>

          {/* SECTION 4: Payment Method */}
          <section className="glass-card rounded-3xl p-6 sm:p-8 space-y-5 border border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-xs font-bold flex items-center justify-center">
                  4
                </span>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-sky-400" /> Payment Method
                </h2>
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30">
                Demonstration Mode
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-400/25 text-xs text-sky-100 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <p>
                <strong className="text-white">Public Demonstration Checkout:</strong> Payments on
                this website are simulated for portfolio and workflow testing. No real charges or
                live card processing occur, and you should never enter real payment card details or
                transfer real funds.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {PAYMENT_METHODS.map((pm) => {
                const Icon = pm.icon;
                const selected = paymentMethod === pm.id;
                return (
                  <button
                    type="button"
                    key={pm.id}
                    onClick={() => {
                      setPaymentMethod(pm.id);
                      if (fieldErrors.paymentMethod) {
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          delete next.paymentMethod;
                          return next;
                        });
                      }
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer relative ${
                      selected
                        ? pm.available
                          ? 'border-[#b4f02e] bg-[#b4f02e]/10 text-white'
                          : 'border-amber-400/60 bg-amber-500/10 text-white'
                        : 'border-white/10 bg-[#0c1629] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <Icon
                        className={`w-5 h-5 ${
                          selected
                            ? pm.available
                              ? 'text-[#b4f02e]'
                              : 'text-amber-300'
                            : 'text-sky-400'
                        }`}
                      />
                      {!pm.available && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                          Unconfigured
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-white">{pm.label}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{pm.subtitle}</p>
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'Cash on Delivery' && (
              <div className="p-4 rounded-2xl bg-[#0c1629] border border-white/10 text-xs text-slate-300 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#b4f02e] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-white">
                    Simulated Cash on Delivery (Demonstration Workflow)
                  </p>
                  <p>
                    Simulates a pay-on-arrival courier order with zero online payment required. Your
                    test order will be created immediately in the database so you or an administrator
                    can track and manage its fulfillment lifecycle.
                  </p>
                </div>
              </div>
            )}

            {paymentMethod === 'Bank Transfer' && (
              <div className="p-4 rounded-2xl bg-[#0c1629] border border-sky-400/25 text-xs text-slate-300 space-y-3">
                <div className="space-y-1">
                  <p className="font-bold text-white">
                    Simulated Bank Deposit Workflow (Do Not Transfer Real Funds)
                  </p>
                  <p>
                    Sample Demo Account:{' '}
                    <strong className="text-sky-300">AUREXA Demo Sandbox Holdings</strong> (Fictional
                    Account: <span className="font-mono text-white">DEMO-0084-9210</span> • Sample
                    SWIFT: <span className="font-mono text-white">DEMO-AURXUS00</span>). Payment
                    status starts as <strong className="text-amber-300">Pending</strong> until an
                    administrator verifies the simulated deposit in the Admin Dashboard.
                  </p>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Optional Simulated Deposit / Receipt Reference
                  </label>
                  <input
                    type="text"
                    value={transferReference}
                    onChange={(e) => setTransferReference(e.target.value)}
                    placeholder="e.g. DEMO-SLIP-2026-9941 (optional test reference)"
                    className="w-full bg-[#070f1f] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
            )}

            {paymentMethod === 'Credit / Debit Card' && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/35 text-xs text-amber-100 flex items-start gap-3">
                <Info className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p className="font-bold text-white">
                    Online Card Gateway Not Configured in This Environment
                  </p>
                  <p>
                    Processing live Credit or Debit Card payments requires a connected payment
                    provider SDK (such as Stripe or PayHere). For your security, AUREXA does not
                    collect card numbers without an active PCI-compliant gateway. Please select{' '}
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('Cash on Delivery')}
                      className="font-bold text-[#b4f02e] underline cursor-pointer"
                    >
                      Cash on Delivery
                    </button>{' '}
                    or{' '}
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('Bank Transfer')}
                      className="font-bold text-sky-300 underline cursor-pointer"
                    >
                      Direct Bank Transfer
                    </button>{' '}
                    to place your order.
                  </p>
                </div>
              </div>
            )}

            {fieldErrors.paymentMethod && (
              <p className="text-xs text-rose-400">{fieldErrors.paymentMethod}</p>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Order Review & Final Authoritative Summary */}
        <aside className="lg:col-span-5 glass-card rounded-3xl p-6 sm:p-8 space-y-6 border border-white/10 lg:sticky lg:top-24">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h2 className="text-lg font-bold text-white">
              Order Review ({cartCount} {cartCount === 1 ? 'item' : 'items'})
            </h2>
            <Link to="/cart" className="text-xs font-semibold text-sky-400 hover:underline">
              Edit Items
            </Link>
          </div>

          {/* Itemized Review List */}
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {cart.map((item) => {
              const chips = formatVariationChips(item.selectedColor, item.selectedVariations);
              const unitPrice = Number(item.price) || 0;
              const origPrice = Number(item.originalPrice) || unitPrice;
              const itemSubtotal = Math.round(unitPrice * item.quantity * 100) / 100;

              return (
                <div
                  key={item.variantKey}
                  className="p-3.5 rounded-2xl bg-[#0b1528] border border-white/[0.07] flex items-start justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <img
                      src={resolveAssetUrl(item.image)}
                      alt={item.name}
                      className="w-14 h-14 rounded-xl object-cover bg-slate-900 border border-white/10 shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <p className="font-bold text-white text-xs sm:text-sm leading-snug truncate">
                        {item.name}
                      </p>
                      {chips.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {chips.map((c) => (
                            <span
                              key={`${c.label}-${c.value}`}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] text-slate-300"
                            >
                              {c.hex && (
                                <span
                                  className="w-2 h-2 rounded-full border border-white/40"
                                  style={{ backgroundColor: c.hex }}
                                />
                              )}
                              {c.value}
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="text-slate-400">
                        Qty <strong className="text-white">{item.quantity}</strong> × $
                        {unitPrice.toFixed(2)}
                        {origPrice > unitPrice && (
                          <span className="line-through text-slate-500 ml-1.5">
                            ${origPrice.toFixed(2)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-bold text-white text-sm">${itemSubtotal.toFixed(2)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Coupon Code Verification Box */}
          <div className="pt-3 border-t border-white/10 space-y-2">
            {appliedPromo ? (
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#b4f02e]/10 border border-[#b4f02e]/30 text-xs">
                <div className="flex items-center gap-2 text-[#b4f02e] font-bold">
                  <Tag className="w-3.5 h-3.5" />
                  <span>
                    {appliedPromo.code} ({formatPromoBadge(appliedPromo, currencySymbol || '$')})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    removeCoupon();
                    setCouponMessage(null);
                  }}
                  className="text-rose-300 hover:text-rose-200 font-semibold cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Promo / Coupon code"
                  className="flex-1 bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  disabled={couponBusy || !couponInput.trim()}
                  onClick={handleApplyCoupon}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
                >
                  {couponBusy ? 'Checking...' : 'Apply'}
                </button>
              </div>
            )}
            {couponMessage && (
              <p
                className={`text-[11px] ${
                  couponMessage.type === 'error' ? 'text-rose-400' : 'text-[#b4f02e]'
                }`}
              >
                {couponMessage.text}
              </p>
            )}
          </div>

          {/* Final Order Summary (Reused directly from CartContext) */}
          <div className="space-y-2.5 text-sm pt-3 border-t border-white/10">
            <div className="flex justify-between text-slate-400">
              <span>Original Subtotal</span>
              <span className="text-slate-200">${originalSubtotal.toFixed(2)}</span>
            </div>

            <div className="flex justify-between text-slate-400">
              <span>Product Discounts</span>
              <span className={productDiscountAmount > 0 ? 'text-emerald-300 font-medium' : 'text-slate-400'}>
                {productDiscountAmount > 0
                  ? `-$${productDiscountAmount.toFixed(2)}`
                  : '$0.00'}
              </span>
            </div>

            <div className="flex justify-between text-slate-400">
              <span>
                Coupon Discount{appliedPromo ? ` (${appliedPromo.code})` : ''}
              </span>
              <span className={couponDiscountAmount > 0 ? 'text-[#b4f02e] font-medium' : 'text-slate-400'}>
                {couponDiscountAmount > 0 ? `-$${couponDiscountAmount.toFixed(2)}` : '$0.00'}
              </span>
            </div>

            <div className="flex justify-between text-slate-300 font-medium pt-1 border-t border-white/[0.06]">
              <span>Discounted Subtotal</span>
              <span className="text-white">${discountedSubtotal.toFixed(2)}</span>
            </div>

            <div className="flex justify-between text-slate-400">
              <span>
                Delivery ({deliveryOption === 'express' ? 'Express' : 'Standard'})
              </span>
              <span className={deliveryCharges === 0 ? 'font-bold text-[#b4f02e]' : 'text-white'}>
                {deliveryCharges === 0 ? 'FREE' : `$${deliveryCharges.toFixed(2)}`}
              </span>
            </div>

            <div className="flex justify-between text-slate-400">
              <span>Tax{taxRatePercent > 0 ? ` (${taxRatePercent}%)` : ''}</span>
              <span className="text-white">${taxAmount.toFixed(2)}</span>
            </div>

            <div className="flex justify-between items-baseline text-xl font-bold text-white pt-3 border-t border-white/10">
              <span>Final Payable Amount</span>
              <span className="text-[#b4f02e]">${finalPayableTotal.toFixed(2)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || paymentUnsupported}
            className="w-full py-4 px-5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(180,240,46,0.28)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-all"
          >
            <Lock className="w-4 h-4" />
            {submitting
              ? 'Validating Stock & Placing Order...'
              : paymentUnsupported
                ? 'Select Supported Payment Method'
                : `Place Order • $${finalPayableTotal.toFixed(2)}`}
          </button>

          <p className="text-[11px] text-slate-400 text-center leading-relaxed">
            All product prices, stock levels, discounts, and totals are re-verified authoritatively
            by the AUREXA server before confirming your order.
          </p>
        </aside>
      </form>
    </div>
  );
}
