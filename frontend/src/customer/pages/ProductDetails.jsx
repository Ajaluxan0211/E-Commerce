import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Star,
  ShoppingCart,
  Heart,
  Check,
  CheckCircle2,
  Truck,
  ShieldCheck,
  RotateCcw,
  Plus,
  Minus,
  Zap,
  AlertCircle,
  BadgeCheck,
  History,
  Send,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { REVIEWS as CATALOG_REVIEWS } from '../../shared/utils/catalogData';
import {
  fetchProductById,
  fetchProductReviews,
  submitProductReview,
} from '../../shared/api/api';
import {
  getColorName,
  getProductGallerySlides,
  getRelevantVariations,
  slugifyProduct,
} from '../../shared/utils/productHelpers';
import { useRecentlyViewed } from '../../shared/utils/useRecentlyViewed';
import ProductImageGallery from '../components/ProductImageGallery';
import ProductCard from '../components/ProductCard';

function resolveProductFromList(list, param = '') {
  if (!param || !Array.isArray(list)) return null;
  const raw = String(param).trim();
  const idPrefixMatch = raw.match(/^(\d+)(?:-|$)/);
  if (idPrefixMatch) {
    const byId = list.find((p) => String(p.id) === idPrefixMatch[1]);
    if (byId) return byId;
  }
  const normalizedSlug = raw.toLowerCase();
  return list.find((p) => slugifyProduct(p.name) === normalizedSlug) || null;
}

export default function ProductDetails() {
  const { id: routeParam } = useParams();
  const navigate = useNavigate();
  const {
    products,
    loadingProducts,
    user,
    cart,
    getCartSkuQty,
    addToCart,
    toggleWishlist,
    wishlist,
    freeShippingThreshold,
    lowStockThreshold,
    currencySymbol,
    refreshProducts,
    notify,
  } = useStore();

  const cachedProduct = useMemo(
    () => resolveProductFromList(products, routeParam),
    [products, routeParam]
  );

  const [product, setProduct] = useState(cachedProduct);
  const [loading, setLoading] = useState(!cachedProduct && loadingProducts);

  // Gallery & Variations state
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [selectedColor, setSelectedColor] = useState('#17191f');
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [selectedStorage, setSelectedStorage] = useState('');
  const [qty, setQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  // Details Tabs ('description' | 'specifications' | 'reviews')
  const [activeTab, setActiveTab] = useState('description');

  // Product Customer Reviews (existing matching catalog reviews + real DB/submitted reviews)
  const [dbReviews, setDbReviews] = useState([]);
  const [reviewForm, setReviewForm] = useState({
    name: user?.name || '',
    rating: 5,
    comment: '',
  });
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (user?.name) {
      setReviewForm((prev) => ({ ...prev, name: prev.name || user.name }));
    }
  }, [user]);

  useEffect(() => {
    const match = resolveProductFromList(products, routeParam);
    if (match) {
      setProduct(match);
      setLoading(false);
      return;
    }

    const idPrefix = String(routeParam || '').match(/^(\d+)(?:-|$)/)?.[1];
    if (idPrefix) {
      setLoading(true);
      fetchProductById(idPrefix)
        .then((res) => setProduct(res))
        .catch(() => setProduct(null))
        .finally(() => setLoading(false));
    } else if (!loadingProducts) {
      setProduct(null);
      setLoading(false);
    }
  }, [routeParam, products, loadingProducts]);

  const variations = useMemo(() => getRelevantVariations(product), [product]);
  const gallerySlides = useMemo(() => getProductGallerySlides(product), [product]);

  // Reset variation selections & load real reviews whenever the active product changes
  useEffect(() => {
    if (!product) return;
    setActiveSlideIdx(0);
    setQty(1);
    setSelectedColor(variations.colors?.[0]?.hex || product.colors?.[0] || '#17191f');
    setSelectedSize(variations.sizes?.[0] || '');
    setSelectedModel(variations.models?.[0] || '');
    setSelectedStorage(variations.storage?.[0] || '');

    fetchProductReviews(product.id)
      .then((rows) => setDbReviews(Array.isArray(rows) ? rows : []))
      .catch(() => setDbReviews([]));
  }, [product?.id]);

  // Track Recently Viewed products
  const { recentIds, clearRecentlyViewed } = useRecentlyViewed(product);

  const recentlyViewedProducts = useMemo(() => {
    if (!product) return [];
    return recentIds
      .filter((rid) => String(rid) !== String(product.id))
      .map((rid) => products.find((p) => String(p.id) === String(rid)))
      .filter(Boolean)
      .slice(0, 4);
  }, [recentIds, products, product]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    const sameCategory = products.filter(
      (p) => p.category === product.category && p.id !== product.id
    );
    if (sameCategory.length >= 4) return sameCategory.slice(0, 4);
    const others = products.filter(
      (p) => p.category !== product.category && p.id !== product.id
    );
    return [...sameCategory, ...others].slice(0, 4);
  }, [products, product]);

  const matchingReviews = useMemo(() => {
    if (!product) return [];
    const staticMatches = CATALOG_REVIEWS.filter((r) =>
      r.product.toLowerCase().includes(product.name.toLowerCase()) ||
      product.name.toLowerCase().includes(r.product.toLowerCase())
    );
    return [...dbReviews, ...staticMatches];
  }, [product, dbReviews]);

  if (loading) {
    return (
      <div className="min-h-[70vh] pt-32 flex items-center justify-center text-slate-400 text-sm">
        Loading product details...
      </div>
    );
  }

  // Handle Unavailable / Missing Product cleanly
  if (!product) {
    return (
      <div className="pt-32 pb-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-xl mx-auto glass-card rounded-3xl p-10 text-center space-y-4 border border-white/10">
          <AlertCircle className="w-12 h-12 text-amber-400 mx-auto" />
          <h1 className="text-2xl font-bold text-white">Product Unavailable</h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            We couldn’t find the product you’re looking for. It may have been discontinued or
            moved in our catalog.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#b4f02e] text-[#04101d] text-xs font-bold"
            >
              <ArrowLeft className="w-4 h-4" /> Browse Shop
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-semibold"
            >
              Back to Home
            </Link>
          </div>
        </div>

        {products.length > 0 && (
          <div className="space-y-6">
            <h2 className="text-xl font-bold text-white">Explore Popular Products</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {products.slice(0, 4).map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const isWishlisted = wishlist.includes(product.id);
  const hasNumericStock = product.stock !== undefined && product.stock !== null;
  const stockCount = hasNumericStock ? Number(product.stock) : null;
  const inCartForSku = getCartSkuQty ? getCartSkuQty(product.id) : 0;
  const remainingAddable =
    hasNumericStock && stockCount !== null ? Math.max(0, stockCount - inCartForSku) : 99;
  const outOfStock =
    product.inStock === false || (hasNumericStock && stockCount <= 0);
  const lowStock =
    !outOfStock && hasNumericStock && stockCount <= (lowStockThreshold || 10);

  const hasDiscount =
    product.originalPrice && Number(product.originalPrice) > Number(product.price);
  const discountPercent = hasDiscount
    ? Math.round(
        ((Number(product.originalPrice) - Number(product.price)) /
          Number(product.originalPrice)) *
          100
      )
    : 0;
  const savingsAmount = hasDiscount
    ? Number(product.originalPrice) - Number(product.price)
    : 0;

  const selectedVariationPayload = {
    ...(selectedSize ? { size: selectedSize } : {}),
    ...(selectedModel ? { model: selectedModel } : {}),
    ...(selectedStorage ? { storage: selectedStorage } : {}),
  };

  const handleColorSelect = (hex) => {
    setSelectedColor(hex);
    const matchingSlideIdx = gallerySlides.findIndex(
      (s) => s.colorMatch && s.colorMatch.toLowerCase() === hex.toLowerCase()
    );
    if (matchingSlideIdx >= 0) {
      setActiveSlideIdx(matchingSlideIdx);
    }
  };

  const handleSlideSelect = (idx) => {
    setActiveSlideIdx(idx);
    const slide = gallerySlides[idx];
    if (slide?.colorMatch) {
      setSelectedColor(slide.colorMatch);
    }
  };

  const handleAddToCart = () => {
    if (outOfStock) return;
    const activeSlide = gallerySlides[activeSlideIdx];
    const cartProduct = activeSlide?.colorMatch
      ? { ...product, image: activeSlide.url }
      : product;
    const added = addToCart(cartProduct, qty, selectedColor, selectedVariationPayload);
    if (added) {
      setQty(1);
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 1400);
    }
  };

  const handleBuyNow = () => {
    if (outOfStock) return;
    const activeSlide = gallerySlides[activeSlideIdx];
    const cartProduct = activeSlide?.colorMatch
      ? { ...product, image: activeSlide.url }
      : product;
    const added = addToCart(cartProduct, qty, selectedColor, selectedVariationPayload);
    if (added || (cart && cart.length > 0)) {
      navigate('/checkout');
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewForm.name.trim() || !reviewForm.comment.trim()) return;
    setSubmittingReview(true);
    try {
      const created = await submitProductReview(product.id, {
        name: reviewForm.name.trim(),
        rating: Number(reviewForm.rating),
        comment: reviewForm.comment.trim(),
      });
      setDbReviews((prev) => [created, ...prev]);
      setReviewForm((prev) => ({ ...prev, comment: '', rating: 5 }));
      refreshProducts();
      notify('Thank you! Your product review has been published.');
    } catch (err) {
      notify(err.message || 'Unable to submit review right now. Please try again.', 'info');
    } finally {
      setSubmittingReview(false);
    }
  };

  const scrollToReviewsTab = () => {
    setActiveTab('reviews');
    const el = document.getElementById('product-info-tabs');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="pt-28 pb-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
      {/* Breadcrumb Navigation */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 text-xs text-slate-400"
      >
        <Link to="/" className="hover:text-white transition-colors">
          Home
        </Link>
        <span>/</span>
        <Link to="/shop" className="hover:text-white transition-colors">
          Shop
        </Link>
        <span>/</span>
        <Link
          to={`/shop?category=${encodeURIComponent(product.category)}`}
          className="hover:text-sky-300 transition-colors"
        >
          {product.category}
        </Link>
        <span>/</span>
        <span className="text-sky-400 font-medium truncate max-w-[240px]">{product.name}</span>
      </nav>

      {/* Top Split: Gallery (Left) + Core Info, Variations & Actions (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Product Image Gallery */}
        <div className="lg:col-span-6 lg:sticky lg:top-24">
          <ProductImageGallery
            slides={gallerySlides}
            activeIndex={activeSlideIdx}
            onSelectIndex={handleSlideSelect}
            badge={product.badge}
            badgeColor={product.badgeColor}
            discountPercent={discountPercent}
            outOfStock={outOfStock}
            productName={product.name}
          />
        </div>

        {/* Right: Product Details, Variations & Purchase Controls */}
        <div className="lg:col-span-6 space-y-6">
          {/* Brand, Category & Stock Pill */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-400/25">
                  {product.brand}
                </span>
                <Link
                  to={`/shop?category=${encodeURIComponent(product.category)}`}
                  className="font-semibold px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border border-white/10 transition-colors"
                >
                  {product.category}
                </Link>
                <span className="font-mono text-slate-500">
                  SKU: {product.sku || `AUX-SKU-${String(product.id).padStart(4, '0')}`}
                </span>
              </div>

              {/* Stock Availability Status */}
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full border ${
                  outOfStock
                    ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                    : lowStock
                      ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    outOfStock
                      ? 'bg-rose-400'
                      : lowStock
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-emerald-400'
                  }`}
                />
                {outOfStock
                  ? 'Out of Stock'
                  : hasNumericStock
                    ? lowStock
                      ? `Low Stock (${stockCount} available)`
                      : `In Stock (${stockCount} available)`
                    : 'In Stock'}
              </span>
            </div>

            <h1 className="font-serif-editorial text-3xl sm:text-4xl lg:text-[2.65rem] leading-tight font-bold text-white">
              {product.name}
            </h1>

            {/* Star Rating & Reviews Anchor */}
            <div className="flex flex-wrap items-center gap-3 text-sm pt-0.5">
              <div className="flex items-center gap-1 text-amber-400">
                {Array.from({ length: 5 }).map((_, i) => {
                  const filled = i < Math.round(Number(product.rating || 4.8));
                  return (
                    <Star
                      key={i}
                      className={`w-4 h-4 ${
                        filled ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                      }`}
                    />
                  );
                })}
              </div>
              <span className="font-bold text-white">
                {Number(product.rating || 4.8).toFixed(1)}
              </span>
              <button
                type="button"
                onClick={scrollToReviewsTab}
                className="text-slate-400 hover:text-sky-300 underline underline-offset-4 text-xs sm:text-sm cursor-pointer"
              >
                ({product.reviews} customer reviews)
              </button>
            </div>
          </div>

          {/* Pricing Block: Discounted Price, Regular Price, Discount % */}
          <div className="p-4 rounded-2xl bg-[#0b1426] border border-white/10 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl sm:text-4xl font-bold text-white">
              {currencySymbol || '$'}{Number(product.price).toFixed(2)}
            </span>
            {hasDiscount && (
              <>
                <span className="text-base sm:text-lg text-slate-500 line-through">
                  {currencySymbol || '$'}{Number(product.originalPrice).toFixed(2)}
                </span>
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#b4f02e] text-[#04101d]">
                  {discountPercent}% OFF
                </span>
                <span className="text-xs font-semibold text-emerald-300">
                  You save {currencySymbol || '$'}{savingsAmount.toFixed(2)}
                </span>
              </>
            )}
          </div>

          {/* Concise Product Summary */}
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            {product.description}
          </p>

          {/* ==================== PRODUCT VARIATIONS ==================== */}
          <div className="space-y-4 pt-1">
            {/* Color Variation */}
            {variations.colors?.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-slate-400">
                    Color
                  </span>
                  <span className="font-semibold text-white">{getColorName(selectedColor)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {variations.colors.map((c) => {
                    const active = selectedColor === c.hex;
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => handleColorSelect(c.hex)}
                        title={c.label}
                        className={`group flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                          active
                            ? 'border-[#b4f02e] bg-[#b4f02e]/10 text-white'
                            : 'border-white/10 bg-[#0b1426] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size Variation */}
            {variations.sizes?.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-slate-400">
                    Size
                  </span>
                  <span className="font-semibold text-sky-300">{selectedSize}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {variations.sizes.map((sz) => {
                    const active = selectedSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setSelectedSize(sz)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? 'border-[#b4f02e] bg-[#b4f02e] text-[#04101d]'
                            : 'border-white/10 bg-[#0b1426] text-slate-300 hover:border-sky-400/40 hover:text-white'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Model Variation */}
            {variations.models?.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-slate-400">
                    Model
                  </span>
                  <span className="font-semibold text-sky-300">{selectedModel}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {variations.models.map((mdl) => {
                    const active = selectedModel === mdl;
                    return (
                      <button
                        key={mdl}
                        type="button"
                        onClick={() => setSelectedModel(mdl)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? 'border-sky-400 bg-sky-500/20 text-white'
                            : 'border-white/10 bg-[#0b1426] text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {mdl}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Storage Capacity Variation */}
            {variations.storage?.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-slate-400">
                    Storage Capacity
                  </span>
                  <span className="font-semibold text-sky-300">{selectedStorage}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {variations.storage.map((st) => {
                    const active = selectedStorage === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setSelectedStorage(st)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? 'border-sky-400 bg-sky-500/20 text-white'
                            : 'border-white/10 bg-[#0b1426] text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Out-of-Stock Alert Banner */}
          {outOfStock && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/30 flex items-start gap-3 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-white">Currently Out of Stock</p>
                <p className="mt-0.5">
                  This item is temporarily sold out. Save it to your wishlist to keep track when
                  inventory is replenished.
                </p>
              </div>
            </div>
          )}

          {/* ==================== SHOPPING ACTIONS ==================== */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center gap-3">
              {/* Quantity Selector */}
              <div
                className={`inline-flex items-center gap-3 bg-[#0e182c] border border-white/15 rounded-xl px-3.5 py-3 ${
                  outOfStock ? 'opacity-45 pointer-events-none' : ''
                }`}
              >
                <button
                  type="button"
                  disabled={outOfStock || qty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold text-white min-w-[26px] text-center">{qty}</span>
                <button
                  type="button"
                  disabled={
                    outOfStock ||
                    (hasNumericStock && qty >= Math.max(1, remainingAddable))
                  }
                  onClick={() =>
                    setQty((q) =>
                      hasNumericStock ? Math.min(Math.max(1, remainingAddable), q + 1) : q + 1
                    )
                  }
                  aria-label="Increase quantity"
                  className="text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Add to Cart */}
              <motion.button
                type="button"
                whileTap={{ scale: outOfStock ? 1 : 0.96 }}
                disabled={outOfStock}
                onClick={handleAddToCart}
                className={`flex-1 min-w-[155px] py-3.5 px-6 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  outOfStock
                    ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    : justAdded
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-[#0ea5e9] hover:bg-[#0284c7] text-white shadow-[0_6px_20px_rgba(14,165,233,0.28)]'
                }`}
              >
                {justAdded ? (
                  <>
                    <Check className="w-4 h-4 stroke-[2.5]" /> Added to Cart
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-4 h-4" /> Add to Cart
                  </>
                )}
              </motion.button>

              {/* Buy Now */}
              <motion.button
                type="button"
                whileTap={{ scale: outOfStock ? 1 : 0.96 }}
                disabled={outOfStock}
                onClick={handleBuyNow}
                className={`flex-1 min-w-[155px] py-3.5 px-6 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  outOfStock
                    ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] shadow-[0_6px_20px_rgba(180,240,46,0.25)]'
                }`}
              >
                <Zap className="w-4 h-4" /> Buy Now
              </motion.button>
            </div>

            {/* Add to Wishlist Button */}
            <button
              type="button"
              onClick={() => toggleWishlist(product)}
              className={`w-full py-3 px-4 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                isWishlisted
                  ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                  : 'border-white/15 bg-white/[0.03] hover:bg-white/[0.08] text-slate-200'
              }`}
            >
              <Heart
                className={`w-4 h-4 ${isWishlisted ? 'fill-rose-500 text-rose-500' : ''}`}
              />
              <span>{isWishlisted ? 'Saved in Your Wishlist' : 'Add to Wishlist'}</span>
            </button>
          </div>

          {/* Delivery, Returns & Warranty Assurances */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs text-slate-300">
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/10">
              <Truck className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Free Shipping over {currencySymbol || '$'}{freeShippingThreshold}</span>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/10">
              <RotateCcw className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>30-Day Easy Returns</span>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/10">
              <ShieldCheck className="w-4 h-4 text-[#b4f02e] shrink-0" />
              <span>2-Year Official Warranty</span>
            </div>
          </div>
        </div>
      </div>

      {/* ==================== TABS: DESCRIPTION / SPECIFICATIONS / REVIEWS ==================== */}
      <section id="product-info-tabs" className="pt-8 border-t border-white/10 space-y-6">
        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
          {[
            { id: 'description', label: 'Product Description' },
            { id: 'specifications', label: 'Specifications' },
            {
              id: 'reviews',
              label: `Customer Reviews (${product.reviews})`,
            },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#b4f02e] text-[#04101d]'
                    : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.09] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Product Description */}
        {activeTab === 'description' && (
          <div className="glass-card rounded-3xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-xl font-bold text-white">About {product.name}</h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                {product.description}
              </p>
              <p className="text-sm text-slate-400 leading-relaxed">
                Designed by <strong className="text-white">{product.brand}</strong> for our{' '}
                <strong className="text-sky-300">{product.category}</strong> collection, every unit
                undergoes strict quality inspection prior to dispatch and ships with tracked courier
                delivery and official warranty protection.
              </p>
            </div>

            <div className="lg:col-span-5 space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-sky-400">
                Key Highlights
              </h3>
              {product.specs?.length > 0 ? (
                <ul className="space-y-2.5">
                  {product.specs.map((spec) => (
                    <li
                      key={spec}
                      className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-200 bg-[#0b1528] border border-white/10 rounded-xl px-4 py-3"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#b4f02e] shrink-0" />
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">
                  Authentic {product.brand} release backed by Aurexa buyer protection.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Product Specifications */}
        {activeTab === 'specifications' && (
          <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <h2 className="text-xl font-bold text-white">Technical Specifications</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
              {[
                { label: 'Product Name', value: product.name },
                { label: 'Brand', value: product.brand },
                { label: 'Category', value: product.category },
                {
                  label: 'Catalog SKU',
                  value: product.sku || `AUX-SKU-${String(product.id).padStart(4, '0')}`,
                },
                {
                  label: 'Stock Status',
                  value: outOfStock
                    ? 'Out of Stock'
                    : hasNumericStock
                      ? `In Stock (${stockCount} units)`
                      : 'In Stock',
                },
                {
                  label: 'Available Finishes',
                  value:
                    variations.colors?.map((c) => c.label).join(', ') || 'Standard Studio Finish',
                },
                ...(product.specs || []).map((s, idx) => ({
                  label: `Feature Specification ${idx + 1}`,
                  value: s,
                })),
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#0b1426] border border-white/[0.07]"
                >
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {row.label}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-white text-right">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 3: Customer Reviews */}
        {activeTab === 'reviews' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Rating Summary + Existing / Submitted Reviews */}
            <div className="lg:col-span-7 space-y-4">
              <div className="glass-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Aggregate Rating
                  </p>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl font-bold text-white">
                      {Number(product.rating || 4.8).toFixed(1)}
                    </span>
                    <span className="text-sm text-slate-400">/ 5.0</span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="flex items-center gap-1 text-amber-400 justify-end">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-amber-400" />
                    ))}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Based on {product.reviews} catalog rating(s)
                  </p>
                </div>
              </div>

              {matchingReviews.length === 0 ? (
                <div className="glass-card rounded-2xl p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-white">
                    No written reviews submitted for {product.name} yet.
                  </p>
                  <p className="text-xs text-slate-400">
                    Purchased or tested this item? Share your honest feedback using the review form.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {matchingReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="glass-card rounded-2xl p-5 space-y-3 border border-white/10"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-white">{rev.name}</span>
                          <BadgeCheck className="w-4 h-4 text-[#b4f02e]" />
                        </div>
                        <span className="text-[11px] text-slate-500">{rev.date}</span>
                      </div>
                      <div className="flex items-center gap-0.5 text-amber-400">
                        {Array.from({ length: Number(rev.rating) || 5 }).map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                        ))}
                      </div>
                      <p className="text-sm text-slate-300 leading-relaxed">“{rev.quote}”</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Submit a Real Review Form */}
            <form
              onSubmit={handleReviewSubmit}
              className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-white">Write a Customer Review</h3>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Your Name</label>
                <input
                  type="text"
                  required
                  placeholder="Your name"
                  value={reviewForm.name}
                  onChange={(e) => setReviewForm({ ...reviewForm, name: e.target.value })}
                  className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">Rating</label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setReviewForm({ ...reviewForm, rating: num })}
                      className="p-1.5 rounded-lg bg-[#0b1426] border border-white/10 cursor-pointer"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          num <= reviewForm.rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Your Review
                </label>
                <textarea
                  rows="3"
                  required
                  placeholder={`What did you like about ${product.name}?`}
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                  className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500 resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="w-full py-3 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          </div>
        )}
      </section>

      {/* ==================== RELATED PRODUCTS ==================== */}
      {relatedProducts.length > 0 && (
        <section className="space-y-6 pt-8 border-t border-white/10">
          <div className="flex items-center justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-sky-400">
                Similar Picks
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">Related Products</h2>
            </div>
            <Link
              to={`/shop?category=${encodeURIComponent(product.category)}`}
              className="text-xs sm:text-sm font-semibold text-sky-400 hover:text-[#b4f02e]"
            >
              More in {product.category} →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {relatedProducts.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      {/* ==================== RECENTLY VIEWED PRODUCTS ==================== */}
      {recentlyViewedProducts.length > 0 && (
        <section className="space-y-6 pt-8 border-t border-white/10">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <History className="w-5 h-5 text-[#b4f02e]" />
              <h2 className="text-xl sm:text-2xl font-bold text-white">
                Recently Viewed Products
              </h2>
            </div>
            <button
              type="button"
              onClick={clearRecentlyViewed}
              className="text-xs text-slate-400 hover:text-rose-300 cursor-pointer"
            >
              Clear History
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recentlyViewedProducts.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
